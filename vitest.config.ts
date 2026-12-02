import { defineConfig } from "vitest/config";
export default defineConfig({
  test: {
    include: ["tests/**/*.test.{ts,tsx}"],
    clearMocks: true,
    testTimeout: 15000,
  },
});
