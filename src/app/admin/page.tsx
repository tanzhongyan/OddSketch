import { notFound } from "next/navigation";

/** Hidden until the allowlist and TOTP gate (admin-access) exists on the server. */
export default function Admin(): never {
  notFound();
}
