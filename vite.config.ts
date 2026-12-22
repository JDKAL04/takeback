import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

// NEXT_PUBLIC_SUPABASE_* are the public settings Vercel's Supabase integration creates. The secret ones have other names and stay out.
export default defineConfig({ plugins: [react()], envPrefix: ['VITE_', 'NEXT_PUBLIC_SUPABASE_'], test: { testTimeout: 60_000 } });
