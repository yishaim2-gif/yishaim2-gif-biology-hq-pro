"use client";

import React from "react";
import { AlertTriangle, RotateCcw } from "lucide-react";

interface ErrorBoundaryProps {
  children: React.ReactNode;
  moduleName?: string;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

/** Gentle Hebrew Error Boundary to keep the rest of the app running smoothly if a module hits a runtime error. */
export default class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, message: "" };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, message: error?.message || "שגיאה בלתי צפויה." };
  }

  componentDidCatch(error: Error) {
    console.error(`[ErrorBoundary:${this.props.moduleName || "module"}]`, error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          className="mx-auto my-6 max-w-xl rounded-3xl border border-rose-200 bg-white p-6 text-center shadow-sm dark:border-rose-900/60 dark:bg-[#111b2e]"
        >
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-500/15 text-rose-600 dark:text-rose-400">
            <AlertTriangle className="h-6 w-6" />
          </div>
          <h2 className="mt-3 text-base font-black text-slate-900 dark:text-white">
            נתקלנו בתקלה קטנה ב{this.props.moduleName ? `מסך ${this.props.moduleName}` : "מסך זה"}
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
            שאר האפליקציה והנתונים שלך ב-Supabase שמורים ובטוחים. אפשר לנסות לטעון מחדש את הרכיב בלחיצה.
          </p>
          {this.state.message && (
            <p className="mt-2 truncate rounded-xl bg-slate-50 px-3 py-1.5 font-mono text-[10px] text-slate-500 dark:bg-slate-900">
              {this.state.message}
            </p>
          )}
          <button
            type="button"
            onClick={() => this.setState({ hasError: false, message: "" })}
            className="btn-brand mt-4 inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-black cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>נסה לטעון שוב</span>
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}
