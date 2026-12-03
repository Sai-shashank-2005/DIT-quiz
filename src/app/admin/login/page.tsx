"use client";

import { useState, useRef } from "react";
import { motion } from "framer-motion";
import { signInWithEmailAndPassword } from "firebase/auth";
import { useRouter } from "next/navigation";
import { auth } from "@/lib/firebase";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { AppHeader } from "@/components/app-header";
import { BlurFade } from "@/components/reactbits/blur-fade";
import { ShinyText } from "@/components/reactbits/shiny-text";
import { Magnet } from "@/components/reactbits/magnet";

export default function AdminLoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [attempts, setAttempts] = useState(0);
  const lockoutUntil = useRef<number>(0);
  const router = useRouter();

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (Date.now() < lockoutUntil.current) {
      const secs = Math.ceil((lockoutUntil.current - Date.now()) / 1000);
      setError(`Too many attempts. Try again in ${secs}s.`);
      return;
    }

    setLoading(true);
    setError("");

    try {
      const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
      const idToken = await cred.user.getIdToken(true);

      const res = await fetch("/api/auth/admin/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idToken }),
      });

      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as {
          error?: { message?: string };
        } | null;
        throw new Error(
          body?.error?.message || "Admin authorization failed",
        );
      }

      router.push("/admin/dashboard");
      router.refresh();
    } catch (err) {
      const newAttempts = attempts + 1;
      setAttempts(newAttempts);
      if (newAttempts >= 5) {
        lockoutUntil.current = Date.now() + 30000;
        setError("Too many attempts. Try again in 30s.");
      } else {
        const message =
          err instanceof Error && err.message.includes("auth/")
            ? "Invalid email or password"
            : err instanceof Error
              ? err.message
              : "Sign in failed";
        setError(message);
      }
      setLoading(false);
    }
  }

  return (
    <div className="min-h-dvh bg-background flex flex-col">
      <AppHeader backLabel="Home" backHref="/" />

      <div className="flex-1 flex items-center justify-center p-6">
        <div className="w-full max-w-sm space-y-8">
          <BlurFade delay={0.1}>
            <div className="text-center space-y-3">
              <motion.div
                className="w-28 h-28 rounded-2xl bg-muted/50 flex items-center justify-center mx-auto"
                initial={{ scale: 0.8 }}
                animate={{ scale: 1 }}
                transition={{ type: "spring", stiffness: 200, damping: 15 }}
              >
                <img
                  src="/logo.jpeg"
                  className="w-16 h-16 object-contain rounded-xl"
                  alt="DIT Logo"
                />
              </motion.div>
              <h1 className="text-2xl font-bold tracking-tight">
                <ShinyText text="DIT" speed={4} />
                <span className="text-muted-foreground"> Quiz</span>
              </h1>
              <p className="text-sm text-muted-foreground">
                Organizer Sign In
              </p>
            </div>
          </BlurFade>

          <BlurFade delay={0.2}>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="email">Admin Email</Label>
                <Input
                  id="email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@example.com"
                  autoComplete="email"
                  required
                  autoFocus
                  className="h-12 text-base"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="password">Password</Label>
                <Input
                  id="password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter password"
                  autoComplete="current-password"
                  required
                  className="h-12 text-base"
                />
              </div>

              {error && (
                <motion.p
                  initial={{ opacity: 0, y: -5 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="text-sm text-destructive font-medium"
                  role="alert"
                >
                  {error}
                </motion.p>
              )}

              <Magnet strength={0.1}>
                <Button
                  type="submit"
                  className="w-full h-12 text-base cursor-pointer shadow-sm shadow-primary/20"
                  disabled={loading}
                >
                  {loading ? "Signing in..." : "Sign In"}
                </Button>
              </Magnet>
            </form>
          </BlurFade>
        </div>
      </div>
    </div>
  );
}
