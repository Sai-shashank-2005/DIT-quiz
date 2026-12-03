"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { ShinyText } from "@/components/reactbits/shiny-text";
import { BlurFade } from "@/components/reactbits/blur-fade";
import { Magnet } from "@/components/reactbits/magnet";
import { SpotlightCard } from "@/components/reactbits/spotlight-card";
import { CountUp } from "@/components/reactbits/count-up";

function Hero() {
  return (
    <section className="min-h-dvh flex items-center justify-center p-6 relative overflow-hidden">
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(33,30,100,0.08),transparent_50%)]" />
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_bottom_right,rgba(33,30,100,0.05),transparent_50%)]" />

      <div className="text-center max-w-full xl:max-w-screen-2xl mx-auto relative z-10 space-y-8">
        <BlurFade delay={0.1}>
          <motion.div
            className="w-36 h-36 rounded-3xl bg-primary/10 flex items-center justify-center mx-auto"
            initial={{ rotate: -8, scale: 0.85 }}
            animate={{ rotate: 0, scale: 1 }}
            transition={{ type: "spring", stiffness: 200, damping: 15 }}
          >
            <img
              src="/logo.jpeg"
              className="w-32 h-32 object-contain rounded-3xl"
              alt="DIT Logo"
            />
          </motion.div>
        </BlurFade>

        <div>
          <h1 className="text-5xl md:text-7xl font-bold tracking-tight">
            <ShinyText
              text="DIT"
              speed={4}
              className="text-5xl md:text-7xl font-bold tracking-tight"
            />
            <span className="text-muted-foreground"> Live Quiz</span>
          </h1>
          <BlurFade delay={0.3}>
            <p className="text-xl md:text-2xl text-muted-foreground mt-4 max-w-xl mx-auto leading-relaxed text-balance">
              Synchronized MCQ quizzes with QR lobby entry, server timers, and
              live 10-team rankings.
            </p>
          </BlurFade>
        </div>

        <BlurFade delay={0.5}>
          <div className="flex flex-col sm:flex-row gap-3 justify-center items-center">
            <Magnet strength={0.12}>
              <Link href="/admin/login">
                <Button
                  size="lg"
                  className="h-14 px-8 text-base cursor-pointer shadow-md shadow-primary/20 hover:shadow-lg hover:shadow-primary/25 transition-all"
                >
                  Organizer Sign In
                </Button>
              </Link>
            </Magnet>
            <a
              href="#how-it-works"
              className="text-sm text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
            >
              How students join ↓
            </a>
          </div>
        </BlurFade>
      </div>
    </section>
  );
}

function HowItWorks() {
  const steps = [
    {
      number: "01",
      title: "Import & Publish Quiz",
      description:
        "Organizers upload a validated .xlsx question bank or edit 4-option MCQs, then publish an immutable quiz version.",
    },
    {
      number: "02",
      title: "Scan QR & Choose Team 1–10",
      description:
        "Students scan the projector QR code, enter their name, select Team 1 through Team 10, and enter the lobby with zero signup.",
    },
    {
      number: "03",
      title: "Synchronized Timed Rounds",
      description:
        "Every student sees the same question and server-synced countdown at once. One final submission per round.",
    },
    {
      number: "04",
      title: "Individual & Team Rankings",
      description:
        "Server grades automatically. Reveal individual and 10-team average rankings live or keep them hidden until finale.",
    },
  ];

  return (
    <section id="how-it-works" className="py-24 px-6">
      <div className="max-w-full xl:max-w-screen-2xl mx-auto">
        <BlurFade>
          <div className="text-center mb-16">
            <p className="text-xs uppercase tracking-widest text-primary font-semibold mb-3">
              How it works
            </p>
            <h2 className="text-3xl md:text-4xl font-bold tracking-tight text-balance">
              From QR scan to live rankings in seconds
            </h2>
          </div>
        </BlurFade>

        <div className="grid md:grid-cols-2 gap-6">
          {steps.map((step, i) => (
            <BlurFade key={step.number} delay={0.1 + i * 0.1}>
              <SpotlightCard className="rounded-2xl border bg-card h-full">
                <div className="p-6 space-y-3">
                  <span className="text-xs font-mono text-primary font-semibold">
                    {step.number}
                  </span>
                  <h3 className="text-lg font-semibold">{step.title}</h3>
                  <p className="text-sm text-muted-foreground leading-relaxed">
                    {step.description}
                  </p>
                </div>
              </SpotlightCard>
            </BlurFade>
          ))}
        </div>
      </div>
    </section>
  );
}

function Stats() {
  const stats = [
    { value: 10, suffix: "", label: "Competing teams" },
    { value: 4, suffix: "", label: "Options per question" },
    { value: 30, suffix: "s", label: "Default server timer" },
    { value: 0, suffix: "", label: "Student passwords", special: true },
  ];

  return (
    <section className="py-20 px-6 bg-muted/30">
      <div className="max-w-full xl:max-w-screen-2xl mx-auto">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-8">
          {stats.map((stat, i) => (
            <BlurFade key={stat.label} delay={0.1 + i * 0.1}>
              <div className="text-center">
                <div className="text-4xl md:text-5xl font-bold tabular-nums text-primary">
                  {stat.special ? (
                    "0"
                  ) : (
                    <CountUp
                      value={stat.value}
                      duration={1.5 + i * 0.3}
                      decimals={0}
                    />
                  )}
                  <span className="text-2xl">{stat.suffix}</span>
                </div>
                <p className="text-sm text-muted-foreground mt-2">
                  {stat.label}
                </p>
              </div>
            </BlurFade>
          ))}
        </div>
      </div>
    </section>
  );
}

function Footer() {
  return (
    <footer className="py-8 px-6 border-t">
      <div className="max-w-full xl:max-w-screen-2xl mx-auto flex items-center justify-between text-xs text-muted-foreground">
        <div className="font-medium">
          <ShinyText text="DIT" speed={5} className="text-xs font-semibold" />
          <span> Live Quiz</span>
        </div>
        <p>Synchronized quiz platform with individual and 10-team rankings.</p>
      </div>
    </footer>
  );
}

export default function Home() {
  return (
    <div className="bg-background">
      <Hero />
      <HowItWorks />
      <Stats />
      <Footer />
    </div>
  );
}
