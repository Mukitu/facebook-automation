"use client";

import * as React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";

export const emailSchema = z.string().email("Enter a valid email");
export const passwordSchema = z
  .string()
  .min(8, "Min 8 characters")
  .regex(/[A-Z]/, "Must include an uppercase letter")
  .regex(/[0-9]/, "Must include a number");

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Required"),
  remember: z.boolean().optional(),
});
export type LoginInput = z.infer<typeof loginSchema>;

export const signupSchema = z
  .object({
    fullName: z.string().min(2, "Required"),
    email: emailSchema,
    password: passwordSchema,
    confirm: z.string(),
    company: z.string().optional(),
    agree: z.literal(true, { errorMap: () => ({ message: "Required" }) }),
  })
  .refine((d) => d.password === d.confirm, {
    message: "Passwords must match",
    path: ["confirm"],
  });
export type SignupInput = z.infer<typeof signupSchema>;

export const forgotSchema = z.object({ email: emailSchema });
export type ForgotInput = z.infer<typeof forgotSchema>;

export const resetSchema = z
  .object({
    password: passwordSchema,
    confirm: z.string(),
  })
  .refine((d) => d.password === d.confirm, {
    message: "Passwords must match",
    path: ["confirm"],
  });
export type ResetInput = z.infer<typeof resetSchema>;

export function useZodForm<T extends z.ZodTypeAny>(
  schema: T,
  defaults?: Partial<z.infer<T>>,
) {
  return useForm<z.infer<T>>({
    resolver: zodResolver(schema),
    defaultValues: defaults as any,
  });
}
