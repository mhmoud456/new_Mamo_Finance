import { cn } from "@/lib/utils";
import { AlertTriangle, RotateCcw } from "lucide-react";
import { Component, ReactNode } from "react";

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  render() {
    if (this.state.hasError) {
      const isArabic = document.documentElement.lang !== "en";
      return (
        <div
          className="flex min-h-screen items-center justify-center bg-background p-6 text-foreground"
          dir={isArabic ? "rtl" : "ltr"}
        >
          <div className="flex w-full max-w-lg flex-col items-center rounded-2xl border border-border bg-card p-8 text-center shadow-sm">
            <div className="mb-4 grid h-12 w-12 place-items-center rounded-xl bg-destructive/10 text-destructive">
              <AlertTriangle className="h-6 w-6" />
            </div>

            <h2 className="text-lg font-bold">
              {isArabic
                ? "حدث خطأ غير متوقع في التطبيق"
                : "An unexpected error occurred"}
            </h2>
            <p className="mt-2 text-sm text-muted-foreground">
              {isArabic
                ? "يمكنك إعادة تحميل الصفحة لاستعادة الجلسة بشكل آمن."
                : "Reload the page to safely restore your session."}
            </p>

            {this.state.error?.message ? (
              <div className="mt-4 max-h-36 w-full overflow-auto rounded-lg bg-muted p-3 text-start">
                <pre className="whitespace-pre-wrap break-words text-xs text-muted-foreground">
                  {this.state.error.message}
                </pre>
              </div>
            ) : null}

            <button
              onClick={() => window.location.reload()}
              className={cn(
                "mt-6 inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-medium",
                "bg-primary text-primary-foreground transition hover:opacity-90 cursor-pointer"
              )}
            >
              <RotateCcw className="h-4 w-4" />
              {isArabic ? "إعادة تحميل الصفحة" : "Reload Page"}
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;
