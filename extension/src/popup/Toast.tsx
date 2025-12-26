/**
 * Toast notification component for TrollHunter popup.
 */
import React, { useEffect, useState } from 'react';
import { getErrorIcon, type ErrorCategory } from '../shared/errors';

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'warning' | 'info';
  message: string;
  category?: ErrorCategory;
  duration?: number;
}

interface ToastProps {
  message: ToastMessage;
  onClose: (id: string) => void;
}

function Toast({ message, onClose }: ToastProps) {
  const [isVisible, setIsVisible] = useState(true);

  useEffect(() => {
    const duration = message.duration || 5000;
    const timer = setTimeout(() => {
      setIsVisible(false);
      setTimeout(() => onClose(message.id), 300);
    }, duration);

    return () => clearTimeout(timer);
  }, [message.id, message.duration, onClose]);

  const bgColor = {
    success: 'bg-green-900/90',
    error: 'bg-red-900/90',
    warning: 'bg-yellow-900/90',
    info: 'bg-blue-900/90',
  }[message.type];

  const borderColor = {
    success: 'border-green-500',
    error: 'border-red-500',
    warning: 'border-yellow-500',
    info: 'border-blue-500',
  }[message.type];

  const icon = message.type === 'error' && message.category
    ? getErrorIcon(message.category)
    : {
        success: '✓',
        error: '✕',
        warning: '⚠',
        info: 'ℹ',
      }[message.type];

  return (
    <div
      className={`
        ${bgColor} ${borderColor}
        border-l-4 rounded-r px-3 py-2 shadow-lg
        flex items-start gap-2
        transition-all duration-300
        ${isVisible ? 'opacity-100 translate-x-0' : 'opacity-0 translate-x-4'}
      `}
    >
      <span className="text-sm flex-shrink-0">{icon}</span>
      <p className="text-xs text-white flex-1">{message.message}</p>
      <button
        onClick={() => {
          setIsVisible(false);
          setTimeout(() => onClose(message.id), 300);
        }}
        className="text-gray-400 hover:text-white text-xs"
      >
        ✕
      </button>
    </div>
  );
}

interface ToastContainerProps {
  messages: ToastMessage[];
  onClose: (id: string) => void;
}

export function ToastContainer({ messages, onClose }: ToastContainerProps) {
  if (messages.length === 0) return null;

  return (
    <div className="fixed top-2 right-2 left-2 z-50 space-y-2">
      {messages.map((msg) => (
        <Toast key={msg.id} message={msg} onClose={onClose} />
      ))}
    </div>
  );
}

/**
 * Hook for managing toast messages.
 */
export function useToast() {
  const [messages, setMessages] = useState<ToastMessage[]>([]);

  const addToast = (
    type: ToastMessage['type'],
    message: string,
    options?: { category?: ErrorCategory; duration?: number }
  ) => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    setMessages((prev) => [
      ...prev,
      { id, type, message, ...options },
    ]);
  };

  const removeToast = (id: string) => {
    setMessages((prev) => prev.filter((m) => m.id !== id));
  };

  const success = (message: string, duration?: number) => addToast('success', message, { duration });
  const error = (message: string, category?: ErrorCategory, duration?: number) =>
    addToast('error', message, { category, duration });
  const warning = (message: string, duration?: number) => addToast('warning', message, { duration });
  const info = (message: string, duration?: number) => addToast('info', message, { duration });

  return {
    messages,
    removeToast,
    success,
    error,
    warning,
    info,
  };
}
