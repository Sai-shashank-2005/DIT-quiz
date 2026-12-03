import {
  type ControlAction,
  type LeaderboardMode,
  type RunState,
} from "@/lib/quiz/schemas";

export interface TransitionCheckInput {
  currentState: RunState;
  action: ControlAction;
  currentRevision: number;
  expectedRevision: number;
  questionIndex: number;
  questionCount: number;
  enrolledCount: number;
  mode?: LeaderboardMode;
}

export interface TransitionCheckResult {
  ok: boolean;
  errorCode?: "CONFLICT" | "QUIZ_CLOSED" | "VALIDATION_ERROR";
  errorMessage?: string;
  nextState?: RunState;
  nextQuestionIndex?: number;
}

export function validateRunTransition(
  input: TransitionCheckInput,
): TransitionCheckResult {
  if (input.currentRevision !== input.expectedRevision) {
    return {
      ok: false,
      errorCode: "CONFLICT",
      errorMessage: "Run state changed elsewhere. Refresh and try again.",
    };
  }

  switch (input.action) {
    case "start": {
      if (input.currentState !== "lobby") {
        return {
          ok: false,
          errorCode: "CONFLICT",
          errorMessage: "Quiz can only be started from the lobby.",
        };
      }
      if (input.questionCount <= 0) {
        return {
          ok: false,
          errorCode: "VALIDATION_ERROR",
          errorMessage: "Cannot start a quiz with zero questions.",
        };
      }
      if (input.enrolledCount <= 0) {
        return {
          ok: false,
          errorCode: "VALIDATION_ERROR",
          errorMessage: "At least one student must join before starting.",
        };
      }
      return { ok: true, nextState: "question_open", nextQuestionIndex: 0 };
    }

    case "closeQuestion": {
      if (input.currentState !== "question_open") {
        return {
          ok: false,
          errorCode: "CONFLICT",
          errorMessage: "No open question to close.",
        };
      }
      return {
        ok: true,
        nextState: "question_closed",
        nextQuestionIndex: input.questionIndex,
      };
    }

    case "nextQuestion": {
      if (input.currentState !== "question_closed") {
        return {
          ok: false,
          errorCode: "CONFLICT",
          errorMessage: "Close the current question before advancing.",
        };
      }
      const nextIdx = input.questionIndex + 1;
      if (nextIdx >= input.questionCount) {
        return {
          ok: false,
          errorCode: "VALIDATION_ERROR",
          errorMessage: "No more questions remaining. End the quiz instead.",
        };
      }
      return {
        ok: true,
        nextState: "question_open",
        nextQuestionIndex: nextIdx,
      };
    }

    case "end": {
      if (
        input.currentState !== "question_open" &&
        input.currentState !== "question_closed"
      ) {
        return {
          ok: false,
          errorCode: "QUIZ_CLOSED",
          errorMessage: "Only an active quiz run can be ended.",
        };
      }
      return {
        ok: true,
        nextState: "ended",
        nextQuestionIndex: input.questionIndex,
      };
    }

    case "cancel": {
      if (input.currentState !== "lobby") {
        return {
          ok: false,
          errorCode: "CONFLICT",
          errorMessage: "Only a lobby run can be cancelled.",
        };
      }
      return {
        ok: true,
        nextState: "cancelled",
        nextQuestionIndex: input.questionIndex,
      };
    }

    case "setLeaderboardMode": {
      if (
        input.currentState !== "lobby" &&
        input.currentState !== "question_open" &&
        input.currentState !== "question_closed" &&
        input.currentState !== "ended"
      ) {
        return {
          ok: false,
          errorCode: "QUIZ_CLOSED",
          errorMessage: "Cannot change leaderboard visibility for cancelled run.",
        };
      }
      if (!input.mode) {
        return {
          ok: false,
          errorCode: "VALIDATION_ERROR",
          errorMessage: "Leaderboard mode is required.",
        };
      }
      if (input.mode === "final" && input.currentState !== "ended") {
        return {
          ok: false,
          errorCode: "CONFLICT",
          errorMessage: "Final leaderboard mode requires the quiz to be ended.",
        };
      }
      return {
        ok: true,
        nextState: input.currentState,
        nextQuestionIndex: input.questionIndex,
      };
    }
  }
}

export function computeRemainingSeconds(
  closesAtMs: number | null,
  estimatedServerNowMs: number,
): number {
  if (!closesAtMs) return 0;
  return Math.max(0, Math.ceil((closesAtMs - estimatedServerNowMs) / 1000));
}

export function isWithinServerDeadline(
  receivedAtMs: number,
  opensAtMs: number,
  closesAtMs: number,
): boolean {
  return receivedAtMs >= opensAtMs && receivedAtMs < closesAtMs;
}
