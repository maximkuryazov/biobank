import { apiClient } from "./client";

export type Role = "admin" | "laborant" | "monitor";

export interface User {
  username: string;
  role: Role;
}

export interface LoginCredentials {
  username: string;
  password: string;
}

export interface LoginResponse {
  token: string;
  user: User;
}

export const authApi = {
  login: async (credentials: LoginCredentials): Promise<LoginResponse> => {
    const data = await apiClient.post<LoginResponse>(
      "/auth/login",
      credentials,
    );

    // Сохраняем токен
    apiClient.setToken(data.token);

    return data;
  },

  logout: () => {
    apiClient.setToken(null);
  },

  getCurrentUser: async (): Promise<User> => {
    return apiClient.get<User>("/auth/me");
  },
};
