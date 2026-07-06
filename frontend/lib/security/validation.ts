import { z } from "zod";

export const fbObjectSchema = z.literal("page");

export const webhookBodySchema = z.object({
  object: fbObjectSchema,
  entry: z.array(
    z.object({
      id: z.string(),
      time: z.number().optional(),
      messaging: z
        .array(
          z.object({
            sender: z.object({ id: z.string() }).passthrough(),
            recipient: z.object({ id: z.string() }).passthrough(),
            timestamp: z.number().optional(),
            message: z
              .object({
                mid: z.string().optional(),
                text: z.string().optional(),
                is_echo: z.boolean().optional(),
              })
              .optional(),
            postback: z
              .object({
                mid: z.string().optional(),
                payload: z.string().optional(),
                title: z.string().optional(),
              })
              .optional(),
          }),
        )
        .optional(),
      changes: z
        .array(
          z.object({
            field: z.string(),
            value: z.record(z.any()),
          }),
        )
        .optional(),
    }),
  ),
});

export type WebhookBody = z.infer<typeof webhookBodySchema>;
