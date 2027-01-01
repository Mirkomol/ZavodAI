import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

export const buttonStyles = cva(
  "inline-flex h-9 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded px-3.5 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50",
  {
    variants: {
      variant: {
        primary: "bg-blueprint text-white hover:bg-blueprint-dark",
        secondary: "border border-steel-300 bg-sheet text-ink hover:bg-steel-50",
        danger: "border border-late/40 bg-sheet text-late hover:bg-late-soft",
        ghost: "text-steel-700 hover:bg-steel-100 hover:text-ink",
      },
    },
    defaultVariants: { variant: "primary" },
  },
);

type ButtonProps = ComponentProps<"button"> & VariantProps<typeof buttonStyles>;

export function Button({ className, variant, type = "button", ...props }: ButtonProps) {
  return <button type={type} className={cn(buttonStyles({ variant }), className)} {...props} />;
}
