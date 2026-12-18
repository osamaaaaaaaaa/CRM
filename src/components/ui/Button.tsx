import type { ButtonHTMLAttributes } from 'react';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost';
  size?: 'sm' | 'md';
}

export function Button({
  variant = 'primary',
  size = 'md',
  className = '',
  type = 'button',
  ...props
}: ButtonProps) {
  const base =
    'inline-flex items-center justify-center gap-1.5 rounded-md font-medium whitespace-nowrap transition-all duration-200 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/30 disabled:pointer-events-none disabled:opacity-50 cursor-pointer';

  // A thumb is not a mouse: on a phone the button is 40 to 44 pixels tall, and from md up it
  // keeps the height the desktop layout was drawn with.
  const sizes = {
    sm: 'h-10 px-3 text-xs md:h-8',
    md: 'h-11 px-4 text-sm md:h-9',
  };

  const variants = {
    primary:
      'bg-blue-600 text-white border border-blue-600 shadow-xs shadow-blue-600/20 hover:bg-blue-500 hover:border-blue-500 hover:shadow-md hover:shadow-blue-600/20',
    secondary:
      'border border-slate-200 bg-white text-slate-700 shadow-2xs hover:bg-slate-50 hover:border-slate-300 hover:text-slate-900',
    danger:
      'border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 hover:border-rose-300',
    ghost: 'text-slate-600 hover:bg-slate-100 hover:text-slate-900',
  };

  return (
    <button
      type={type}
      className={`${base} ${sizes[size]} ${variants[variant]} ${className}`}
      {...props}
    />
  );
}
