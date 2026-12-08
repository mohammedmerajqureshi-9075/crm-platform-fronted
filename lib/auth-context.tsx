
"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";
import api from "./api";

export type User = {
  _id?: string;
  id?: string;
  name?: string;
  email: string;
  role: "Admin" | "Staff";
};

type AuthContextType = {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  signup: (
    name: string,
    email: string,
    password: string
  ) => Promise<void>;
  logout: () => void;
};

const AuthContext = createContext<AuthContextType | undefined>(undefined);

function getPayload(response: any) {
  return response?.data?.data ?? response?.data;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const router = useRouter();

  useEffect(() => {
    try {
      const token = localStorage.getItem("token");
      const savedUser = localStorage.getItem("user");

      if (token && savedUser) {
        const parsedUser = JSON.parse(savedUser) as User;

        if (
          parsedUser &&
          ["Admin", "Staff"].includes(parsedUser.role)
        ) {
          setUser(parsedUser);
        } else {
          localStorage.removeItem("token");
          localStorage.removeItem("user");
        }
      }
    } catch {
      localStorage.removeItem("token");
      localStorage.removeItem("user");
    } finally {
      setLoading(false);
    }
  }, []);

  const login = useCallback(
    async (email: string, password: string) => {
      const response = await api.post("/auth/login", {
        email: email.trim().toLowerCase(),
        password,
      });

      const payload = getPayload(response);
      const token = payload?.token ?? payload?.accessToken;
      const loggedInUser = payload?.user ?? payload?.staff;

      if (!token || !loggedInUser) {
        throw new Error(
          "Login response mein token ya user nahi mila. Backend response check karein."
        );
      }

      if (!["Admin", "Staff"].includes(loggedInUser.role)) {
        throw new Error("Backend ne valid Admin/Staff role return nahi kiya.");
      }

      localStorage.setItem("token", token);
      localStorage.setItem("user", JSON.stringify(loggedInUser));

      setUser(loggedInUser);
     router.replace("/dashboard");
    },
    [router]
  );

  const signup = useCallback(
    async (name: string, email: string, password: string) => {
      await api.post("/auth/register", {
        name: name.trim(),
        email: email.trim().toLowerCase(),
        password,
      });

      router.push("/login?registered=true");
    },
    [router]
  );

  const logout = useCallback(() => {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    setUser(null);
    router.replace("/login");
  }, [router]);

  return (
    <AuthContext.Provider
      value={{ user, loading, login, signup, logout }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error("useAuth must be used inside AuthProvider");
  }

  return context;
}
