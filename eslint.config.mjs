// @ts-check

import eslint from "@eslint/js";
import tseslint from "typescript-eslint";

export default tseslint.config(
  eslint.configs.recommended,
  tseslint.configs.recommendedTypeChecked,
  {
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
  },
  tseslint.configs.strict,
  tseslint.configs.stylistic,
  [
    {
      ignores: [
        "eslint.config.mjs",
        "build.ts",
        "*.js",
        "src-tauri/*",
        "src/hooks/use-toast.ts",
      ],
      rules: {
        "@typescript-eslint/no-misused-promises": [
          "error",
          {
            checksVoidReturn: {
              arguments: false,
              attributes: false,
            },
          },
        ],
        // Bun's dev server only loads the used parts of the router. This hook
        // loads them in an order that its circular imports cannot handle, so the
        // app crashes at startup, though only in development.
        "no-restricted-imports": [
          "error",
          {
            paths: [
              {
                name: "@tanstack/react-router",
                importNames: ["useNavigate"],
                message:
                  "It crashes the dev server. Use the useNavigate of the route, or useRouter().navigate.",
              },
            ],
          },
        ],
      },
    },
  ]
);
