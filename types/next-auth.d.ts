import { Role } from "@prisma/client";

import type { StaffLoginState } from "@/lib/staff-login";
import "next-auth";
import "next-auth/jwt";

declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      role: Role;
      name?: string | null;
      email?: string | null;
      image?: string | null;
      /** Staff only: Telegram approval of this login. Undefined for customers. */
      staffLogin?: StaffLoginState;
      staffLoginId?: string;
    };
  }

  interface User {
    role: Role;
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    id: string;
    role: Role;
    staffLoginId?: string;
    staffLogin?: StaffLoginState;
    /** When this session signed in (ms). Staff sessions end 12 hours later. */
    loginAt?: number;
    /** Fingerprint of the password hash at sign-in; a password change ends the session. */
    pwd?: string;
  }
}
