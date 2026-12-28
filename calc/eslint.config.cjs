const {defineConfig} = require("eslint/config");
const js = require("@eslint/js");
const globals = require("globals");
const stylistic = require("@stylistic/eslint-plugin");
const ts = require("@typescript-eslint/eslint-plugin");
const pkmn = require("@pkmn/eslint-config");

const typescript = pkmn.overrides.find(config => config.parser === "@typescript-eslint/parser");

module.exports = defineConfig(
  {ignores: ["dist/**", "src/test/**"]},
  {
    files: typescript.files,
    extends: [js.configs.recommended, {rules: pkmn.rules}, ts.configs["flat/recommended-type-checked"]],
    languageOptions: {
      globals: globals.node,
      parserOptions: {...typescript.parserOptions, tsconfigRootDir: __dirname},
    },
    plugins: {"@stylistic": stylistic},
    rules: {
      ...typescript.rules,
      "no-extra-semi": "error",
      "no-useless-assignment": "off",
      "@typescript-eslint/ban-types": "off",
      "@typescript-eslint/no-empty-object-type": "error",
      "@typescript-eslint/no-unsafe-function-type": "error",
      "@typescript-eslint/no-wrapper-object-types": "error",
      "@typescript-eslint/no-parameter-properties": "off",
      "@typescript-eslint/parameter-properties": "error",
      "@typescript-eslint/no-throw-literal": "off",
      "@typescript-eslint/only-throw-error": "error",
      "@typescript-eslint/member-delimiter-style": "off",
      "@stylistic/member-delimiter-style": "error",
      "@typescript-eslint/quotes": "off",
      "@stylistic/quotes": ["error", "single", {"avoidEscape": true}],
      "@typescript-eslint/semi": "off",
      "@stylistic/semi": ["error", "always"],
      "@typescript-eslint/type-annotation-spacing": "off",
      "@stylistic/type-annotation-spacing": "error",
      "@typescript-eslint/indent": "off",
      "@stylistic/indent": ["error", 2, {"flatTernaryExpressions": true, "SwitchCase": 0}],
      "@typescript-eslint/no-shadow": "off",
      "@typescript-eslint/no-unused-vars": "off",
      "@typescript-eslint/prefer-for-of": "off",
      "@typescript-eslint/prefer-optional-chain": ["error", {"requireNullish": true}],
      "@typescript-eslint/restrict-template-expressions": "off",
      "@typescript-eslint/consistent-type-imports": "error",
      "prefer-object-spread": "off"
    },
  }
);
