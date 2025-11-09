"use client";
import * as React from "react";

export function Slider({ value, min = 0, max = 100, step = 1, onValueChange, className }: {
  value: number[];
  min?: number;
  max?: number;
  step?: number;
  onValueChange: (v: number[]) => void;
  className?: string;
}) {
  return (
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={value[0]}
      onChange={(e) => onValueChange([Number(e.target.value)])}
      className={`h-1 w-full cursor-pointer appearance-none rounded bg-white/20 accent-white/80 ${className || ""}`}
    />
  );
}

export default Slider;
