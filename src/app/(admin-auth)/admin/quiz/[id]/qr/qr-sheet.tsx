"use client";

import { useState } from "react";
import Link from "next/link";
import QRCode from "react-qr-code";
import { motion } from "framer-motion";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { BlurFade } from "@/components/reactbits/blur-fade";
import { ShinyText } from "@/components/reactbits/shiny-text";
import { SplitText } from "@/components/reactbits/split-text";
import { Magnet } from "@/components/reactbits/magnet";
import { SpotlightCard } from "@/components/reactbits/spotlight-card";
import { AppHeader } from "@/components/app-header";

interface QuizQRSheetProps {
  quizId: string;
  runId: string;
  quizTitle: string;
  initialJoinUrl: string;
  runState: string;
}

export function QuizQRSheet({
  quizId,
  runId,
  quizTitle,
  initialJoinUrl,
  runState,
}: QuizQRSheetProps) {
  const [joinUrl, setJoinUrl] = useState(initialJoinUrl);
  const [copied, setCopied] = useState(false);
  const [rotating, setRotating] = useState(false);

  function handleCopy() {
    if (!joinUrl) return;
    void navigator.clipboard.writeText(joinUrl);
    setCopied(true);
    toast.success("Join link copied!");
    setTimeout(() => setCopied(false), 2000);
  }

  function handleDownload() {
    const svg = document.querySelector(".qr-code-container svg");
    if (!svg) return;
    const svgData = new XMLSerializer().serializeToString(svg);
    const canvas = document.createElement("canvas");
    canvas.width = 560;
    canvas.height = 560;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const img = new Image();
    img.onload = () => {
      ctx.fillStyle = "white";
      ctx.fillRect(0, 0, 560, 560);
      ctx.drawImage(img, 0, 0, 560, 560);
      const a = document.createElement("a");
      a.download = `quiz-join-qr-${runId.slice(0, 8)}.png`;
      a.href = canvas.toDataURL("image/png");
      a.click();
      toast.success("QR code downloaded!");
    };
    img.src = "data:image/svg+xml;base64," + btoa(svgData);
  }

  async function handleRotate() {
    setRotating(true);
    try {
      const res = await fetch(
        `/api/admin/quizzes/${quizId}/runs/${runId}/rotate-token`,
        { method: "POST" },
      );
      const data = (await res.json()) as {
        joinUrl?: string;
        error?: { message?: string };
      };
      if (!res.ok || !data.joinUrl) {
        toast.error(data.error?.message || "Could not rotate join link");
        return;
      }
      setJoinUrl(data.joinUrl);
      toast.success("Join link rotated. Previous QR code is now invalid.");
    } catch {
      toast.error("Could not rotate join link");
    } finally {
      setRotating(false);
    }
  }

  return (
    <div className="min-h-dvh bg-background flex flex-col">
      <div className="print:hidden">
        <AppHeader
          title="Quiz Join QR"
          subtitle={quizTitle}
          backLabel="Host Controls"
          backHref={`/admin/quiz/${quizId}/run/${runId}`}
        />
      </div>

      <div className="flex-1">
        <div className="p-5 max-w-lg mx-auto print:hidden">
          <BlurFade delay={0.1}>
            <p className="text-sm text-muted-foreground mb-5">
              Display this QR code on the projector or print it for students.
              Students scan to enter their name and Team 1–10.
            </p>
          </BlurFade>

          <BlurFade delay={0.2}>
            <div className="flex gap-2 flex-wrap">
              <Magnet strength={0.12}>
                <Button onClick={() => window.print()} className="cursor-pointer">
                  Print QR Code
                </Button>
              </Magnet>
              <Button
                variant="outline"
                onClick={handleCopy}
                className="cursor-pointer"
                disabled={!joinUrl}
              >
                {copied ? "Copied!" : "Copy Join Link"}
              </Button>
              <Button
                variant="outline"
                onClick={handleDownload}
                className="cursor-pointer"
                disabled={!joinUrl}
              >
                Download PNG
              </Button>
              {runState === "lobby" && (
                <Button
                  variant="destructive"
                  onClick={handleRotate}
                  disabled={rotating}
                  className="cursor-pointer"
                >
                  {rotating ? "Rotating..." : "Rotate Join Link"}
                </Button>
              )}
            </div>
          </BlurFade>
        </div>

        <div className="flex flex-col items-center justify-center p-8 text-center print:p-16">
          <BlurFade delay={0.3}>
            <SpotlightCard className="p-8 rounded-2xl border bg-card shadow-sm max-w-sm w-full print:shadow-none print:border-2">
              <div className="mb-6">
                <ShinyText
                  text="DIT LIVE QUIZ"
                  speed={4}
                  className="text-sm font-bold tracking-wider uppercase text-primary"
                />
                <SplitText
                  text={quizTitle}
                  className="text-2xl font-bold mt-1"
                  delay={0.04}
                />
              </div>

              {joinUrl ? (
                <motion.div
                  className="qr-code-container bg-white p-5 rounded-xl border inline-block"
                  initial={{ scale: 0.9, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ type: "spring", stiffness: 200, damping: 20 }}
                >
                  <QRCode value={joinUrl} size={220} level="H" />
                </motion.div>
              ) : (
                <div className="p-6 text-sm text-muted-foreground border rounded-xl">
                  Join link is no longer active.
                </div>
              )}

              <div className="mt-6 space-y-1">
                <p className="text-base font-semibold">
                  Scan to join quiz lobby
                </p>
                <p className="text-xs text-muted-foreground">
                  Enter your name & select Team 1–10 · No account needed
                </p>
              </div>
            </SpotlightCard>
          </BlurFade>

          {joinUrl && (
            <div className="mt-4 print:hidden">
              <Link
                href={joinUrl}
                target="_blank"
                className="text-xs text-primary underline underline-offset-4"
              >
                Open Student Join Page →
              </Link>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
