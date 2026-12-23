import js from "@eslint/js";
import reactHooks from "eslint-plugin-react-hooks";
import globals from "globals";

// Marks components used in JSX as "used", so no-unused-vars understands them.
const jsxUses = {
  rules: {
    "mark-used": {
      create: (context) => ({
        JSXOpeningElement(node) {
          let name = node.name;
          while (name.type === "JSXMemberExpression") name = name.object;
          if (name.type === "JSXIdentifier") context.sourceCode.markVariableAsUsed(name.name, node);
        },
      }),
    },
  },
};

export default [
  { ignores: ["dist", "public/models", "node_modules"] },
  js.configs.recommended,
  {
    files: ["**/*.{js,jsx}"],
    languageOptions: {
      ecmaVersion: "latest",
      sourceType: "module",
      parserOptions: { ecmaFeatures: { jsx: true } },
      globals: globals.browser,
    },
    plugins: { "react-hooks": reactHooks, jsx: jsxUses },
    rules: {
      "jsx/mark-used": "error",
      "react-hooks/rules-of-hooks": "error",
      "no-console": ["error", { allow: ["warn", "error"] }],
    },
  },
  { files: ["api/**", "tests/**", "*.config.js"], languageOptions: { globals: globals.node } },
  { files: ["public/sw.js"], languageOptions: { globals: globals.serviceworker } },
];
