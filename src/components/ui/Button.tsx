import type { ButtonHTMLAttributes } from 'react';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost';
}

export function Button({
  variant = 'primary',
  className = '',
  type = 'button',
  ...props
}: ButtonProps) {
  const base =
    'inline-flex h-9 items-center justify-center rounded-md px-4 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400 disabled:pointer-events-none disabled:opacity-50';

  const variants = {
    primary: 'bg-zinc-100 text-zinc-950 hover:bg-zinc-200',
    secondary: 'border border-zinc-800 bg-zinc-900 text-zinc-100 hover:bg-zinc-800',
    ghost: 'text-zinc-300 hover:bg-zinc-800 hover:text-zinc-100',
  };

  return <button type={type} className={`${base} ${variants[variant]} ${className}`} {...props} />;
}
