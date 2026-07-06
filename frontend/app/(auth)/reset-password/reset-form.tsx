"use client";

import { useRouter } from "next/navigation";
import { useZodForm, resetSchema } from "@/hooks/use-form";
import { Input, Label } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { createClient } from "@/lib/supabase/client";

export function ResetForm() {
  const router = useRouter();
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useZodForm(resetSchema, { password: "", confirm: "" });

  async function onSubmit(values: any) {
    const supabase = createClient();
    const { error } = await supabase.auth.updateUser({
      password: values.password,
    });
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Password updated!");
    router.push("/dashboard");
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="mt-6 space-y-4">
      <div>
        <Label htmlFor="password">New password</Label>
        <Input id="password" type="password" className="mt-1" {...register("password")} />
        {errors.password && (
          <p className="mt-1 text-xs text-destructive">{errors.password.message as string}</p>
        )}
      </div>
      <div>
        <Label htmlFor="confirm">Confirm password</Label>
        <Input id="confirm" type="password" className="mt-1" {...register("confirm")} />
        {errors.confirm && (
          <p className="mt-1 text-xs text-destructive">{errors.confirm.message as string}</p>
        )}
      </div>
      <Button type="submit" loading={isSubmitting} className="w-full">
        Update password
      </Button>
    </form>
  );
}
