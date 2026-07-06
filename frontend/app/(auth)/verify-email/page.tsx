import Link from "next/link";
import { Card } from "@/components/ui/card";
import { Mail } from "lucide-react";

export const metadata = { title: "Verify your email" };

export default function VerifyEmailPage() {
  return (
    <Card className="p-8 text-center">
      <div className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-primary/15 text-primary">
        <Mail className="h-6 w-6" />
      </div>
      <h1 className="mt-4 text-2xl font-bold">Check your inbox</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        We've sent you a verification link. Please click it to activate your account.
      </p>
      <Link
        href="/login"
        className="mt-6 inline-flex text-sm font-medium text-primary hover:underline"
      >
        Back to sign in
      </Link>
    </Card>
  );
}
