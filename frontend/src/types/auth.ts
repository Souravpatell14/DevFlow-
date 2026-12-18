export interface AuthUser {
  id: string;
  name: string;
  username: string;
  email: string;
  avatarUrl: string | null;
  githubUsername: string | null;
}

export interface LoginInput {
  email: string;
  password: string;
}

export interface RegisterInput {
  name: string;
  username: string;
  email: string;
  password: string;
}

export interface UpdateProfileInput {
  name?: string;
  username?: string;
  avatarUrl?: string | null;
  githubUsername?: string | null;
}

export interface ChangePasswordInput {
  currentPassword: string;
  newPassword: string;
}
