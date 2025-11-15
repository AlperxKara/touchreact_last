'use client';

import { motion } from 'framer-motion';
import { Check, X } from 'lucide-react';
import { cn } from '@/lib/utils';

interface FeedbackProps {
  type: 'correct' | 'incorrect' | 'timeout';
  show: boolean;
  onComplete?: () => void;
}

export function Feedback({ type, show, onComplete }: FeedbackProps) {
  if (!show) return null;

  const config = {
    correct: {
      icon: Check,
      color: 'text-green-500',
      bg: 'bg-green-50 dark:bg-green-900/20',
      border: 'border-green-200 dark:border-green-800',
      message: 'Correct!',
    },
    incorrect: {
      icon: X,
      color: 'text-red-500',
      bg: 'bg-red-50 dark:bg-red-900/20',
      border: 'border-red-200 dark:border-red-800',
      message: 'Incorrect',
    },
    timeout: {
      icon: X,
      color: 'text-amber-500',
      bg: 'bg-amber-50 dark:bg-amber-900/20',
      border: 'border-amber-200 dark:border-amber-800',
      message: 'Too Slow',
    },
  };

  const { icon: Icon, color, bg, border, message } = config[type];

  return (
    <motion.div
      initial={{ scale: 0, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      exit={{ scale: 0, opacity: 0 }}
      transition={{ duration: 0.3 }}
      onAnimationComplete={onComplete}
      className={cn(
        'fixed inset-0 flex items-center justify-center z-50',
        'pointer-events-none'
      )}
    >
      <motion.div
        className={cn(
          'flex items-center gap-3 px-6 py-4 rounded-lg shadow-lg',
          bg,
          border,
          'border-2'
        )}
        initial={{ y: 20 }}
        animate={{ y: 0 }}
        transition={{ duration: 0.3, delay: 0.1 }}
      >
        <Icon className={cn('w-8 h-8', color)} />
        <span className={cn('text-xl font-semibold', color)}>
          {message}
        </span>
      </motion.div>
    </motion.div>
  );
}