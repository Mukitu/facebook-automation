"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { useZodForm, signupSchema } from "@/hooks/use-form";
import { Input, Label } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";

export function SignupForm() {
  const router = useRouter();
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useZodForm(signupSchema, {
    fullName: "",
    email: "",
    password: "",
    confirm: "",
    company: "",
  });

  async function onSubmit(values: any) {
    const supabase = createClient();
    const { error } = await supabase.auth.signUp({
      email: values.email,
      password: values.password,
      options: {
        emailRedirectTo: `${window.location.origin}/dashboard`,
        data: { full_name: values.fullName, company: values.company },
      },
    });
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Account created! Check your email to confirm.");
    router.push("/verify-email");
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="mt-6 space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <Label htmlFor="fullName">Full name</Label>
          <Input id="fullName" className="mt-1" {...register("fullName")} />
          {errors.fullName && (
            <p className="mt-1 text-xs text-destructive">{errors.fullName.message as string}</p>
          )}
        </div>
        <div>
          <Label htmlFor="company">Company</Label>
          <Input id="company" className="mt-1" {...register("company")} />
        </div>
      </div>
      <div>
        <Label htmlFor="email">Email</Label>
        <Input id="email" type="email" autoComplete="email" className="mt-1" {...register("email")} />
        {errors.email && (
          <p className="mt-1 text-xs text-destructive">{errors.email.message as string}</p>
        )}
      </div>
      <div>
        <Label htmlFor="password">Password</Label>
        <Input
          id="password"
          type="password"
          autoComplete="new-password"
          className="mt-1"
          {...register("password")}
        />
        {errors.password && (
          <p className="mt-1 text-xs text-destructive">{errors.password.message as string}</p>
        )}
      </div>
      <div>
        <Label htmlFor="confirm">Confirm password</Label>
        <Input
          id="confirm"
          type="password"
          autoComplete="new-password"
          className="mt-1"
          {...register("confirm")}
        />
        {errors.confirm && (
          <p className="mt-1 text-xs text-destructive">{errors.confirm.message as string}</p>
        )}
      </div>
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" className="mt-1" {...register("agree")} />
        <span className="text-muted-foreground">
          I agree to the <Link href="#" className="text-primary hover:underline">Terms</Link>{" "}
          and <Link href="#" className="text-primary hover:underline">Privacy Policy</Link>.
        </span>
      </label>
      {errors.agree && (
        <p className="text-xs text-destructive">{errors.agree.message as string}</p>
      )}
      <Button type="submit" loading={isSubmitting} className="w-full">
        Create account
      </Button>
    </form>
  );
}
