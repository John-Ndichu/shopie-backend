import {
  Injectable,
  UnauthorizedException,
  BadRequestException,
  Logger,
  InternalServerErrorException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import * as crypto from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import { ForgotPasswordDto } from './dto/forgot-password.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { Prisma, User } from 'generated/prisma';

type UserWithoutPassword = Omit<User, 'password'>;

// Define the auth response type
export interface RegisterResponse {
  success: boolean;
  message: string;
  data: any;
}

// Define the auth response interface for login
export interface LoginResponse {
  access_token: string;
  user: UserWithoutPassword;
}

// Define JWT payload interface
interface JwtPayload {
  sub: string;
  email: string;
  role: string;
}

// Define password reset response interface
interface PasswordResetResponse {
  message: string;
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  private readonly saltRounds = 12;
  private readonly resetTokenExpiryHours = 1;

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
  ) {}

  async register(registerDto: RegisterDto): Promise<RegisterResponse> {
    const { email, password, firstName, lastName, role } = registerDto;

    try {
      // Check if user already exists
      const existingUser = await this.prisma.user.findUnique({
        where: { email },
      });
      if (existingUser) {
        throw new BadRequestException('User with this email already exists');
      }

      // Hash password
      const hashedPassword = await bcrypt.hash(password, this.saltRounds);

      // Create user
      const createUserData: Prisma.UserCreateInput = {
        email,
        password: hashedPassword,
        firstName,
        lastName,
        role: role ?? 'CUSTOMER',
      };

      const user = await this.prisma.user.create({
        data: createUserData,
      });

      this.logger.log(`New user registered: ${email}`);

      // Remove password from response
      const userWithoutPassword = this.excludePassword(user);

      return {
        success: true,
        message: 'User Registered Successfully',
        data: userWithoutPassword,
      };
    } catch (error) {
      this.logger.error(`Registration failed for ${email}:`, error);

      // Re-throw known exceptions
      if (error instanceof BadRequestException) {
        throw error;
      }

      // Handle Prisma unique constraint violations
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (error.code === 'P2002') {
          throw new BadRequestException('User with this email already exists');
        }
      }
      throw new InternalServerErrorException('Registration failed');
    }
  }

  async login(loginDto: LoginDto): Promise<LoginResponse> {
    const { email, password } = loginDto;

    // Find user
    const user = await this.prisma.user.findUnique({
      where: { email },
    });

    if (!user || !user.isActive) {
      throw new UnauthorizedException('Invalid Credentials');
    }

    // Verify password
    const isPasswordValid = await bcrypt.compare(password, user.password);
    if (!isPasswordValid) {
      throw new UnauthorizedException('Invalid credentials');
    }

    this.logger.log(`User logged in: ${email}`);

    // Generate JWT token
    const payload: JwtPayload = {
      sub: user.id,
      email: user.email,
      role: user.role,
    };
    const access_token = this.jwtService.sign(payload);

    // Remove password from response
    const userWithoutPassword = this.excludePassword(user);

    return {
      access_token,
      user: userWithoutPassword,
    };
  }

  async validateUser(
    email: string,
    password: string,
  ): Promise<UserWithoutPassword | null> {
    const user = await this.prisma.user.findUnique({
      where: { email },
    });

    if (!user || !user.isActive) {
      return null;
    }

    const isPasswordValid = await bcrypt.compare(password, user.password);
    if (!isPasswordValid) {
      return null;
    }

    return this.excludePassword(user);
  }

  async forgotPassword(
    forgotPasswordDto: ForgotPasswordDto,
  ): Promise<PasswordResetResponse> {
    const { email } = forgotPasswordDto;

    const user = await this.prisma.user.findUnique({
      where: { email },
    });

    if (!user) {
      // Don't reveal if user exists or not - return same message
      return { message: 'If the email exists, a reset link has been sent' };
    }

    // Generate reset token
    const resetToken = crypto.randomBytes(32).toString('hex');
    const resetTokenExpiry = new Date(
      Date.now() + this.resetTokenExpiryHours * 60 * 60 * 1000,
    );

    const updateData: Prisma.UserUpdateInput = {
      resetToken,
      resetTokenExpiry,
    };

    await this.prisma.user.update({
      where: { id: user.id },
      data: updateData,
    });

    this.logger.log(
      `Password reset requested for: ${email}, token: ${resetToken}`,
    );

    return { message: 'If the email exists, a reset link has been sent' };
  }

  async resetPassword(
    resetPasswordDto: ResetPasswordDto,
  ): Promise<PasswordResetResponse> {
    const { token, newPassword } = resetPasswordDto;

    const whereClause: Prisma.UserWhereInput = {
      resetToken: token,
      resetTokenExpiry: {
        gt: new Date(),
      },
    };

    const user = await this.prisma.user.findFirst({
      where: whereClause,
    });

    if (!user) {
      throw new BadRequestException('Invalid or expired reset token');
    }

    // Hash new password
    const hashedPassword = await bcrypt.hash(newPassword, this.saltRounds);

    // Update password and clear reset token
    const updateData: Prisma.UserUpdateInput = {
      password: hashedPassword,
      resetToken: null,
      resetTokenExpiry: null,
    };

    await this.prisma.user.update({
      where: { id: user.id },
      data: updateData,
    });

    this.logger.log(`Password reset completed for user: ${user.email}`);

    return { message: 'Password has been reset successfully' };
  }

  /**
   * Helper method to exclude password from user object
   */
  private excludePassword(user: User): UserWithoutPassword {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { password, ...userWithoutPassword } = user;
    return userWithoutPassword;
  }
}
