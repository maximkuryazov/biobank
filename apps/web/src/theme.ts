import {
  createSystem,
  defaultConfig,
  defineConfig,
  defineSemanticTokens,
  defineSlotRecipe,
  defineTokens,
} from "@chakra-ui/react";

const cardRecipe = defineSlotRecipe({
  className: "card",
  slots: ["root", "header", "body", "footer", "title", "description"],
  base: {
    root: {
      "--card-padding": "spacing.4",
    },
    header: {
      padding: "var(--card-padding)",
    },
    body: {
      padding: "var(--card-padding)",
    },
    footer: {
      padding: "var(--card-padding)",
    },
  },
  variants: {
    size: {
      sm: { root: { "--card-padding": "spacing.3" } },
      md: { root: { "--card-padding": "spacing.4" } },
      lg: { root: { "--card-padding": "spacing.6" } },
    },
  },
  defaultVariants: {
    size: "md",
  },
});

const tableRecipe = defineSlotRecipe({
  className: "table",
  slots: ["root", "header", "body", "row", "columnHeader", "cell"],
  base: {
    columnHeader: {
      px: "4",
      py: "3",
    },
    cell: {
      px: "4",
      py: "3",
    },
  },
});

const dialogRecipe = defineSlotRecipe({
  className: "dialog",
  slots: [
    "content",
    "header",
    "body",
    "footer",
    "title",
    "description",
    "trigger",
    "backdrop",
    "positioner",
    "closeTrigger",
  ],
  base: {
    content: {
      p: "4",
      borderRadius: "xl",
    },
    header: {
      p: "4",
    },
    body: {
      p: "4",
    },
    footer: {
      p: "4",
    },
  },
});

const tokens = defineTokens({
  colors: {
    linear: {
      accent: { value: "#5e6ad2" },
      accentHover: { value: "#4e58c9" },
      accentSoft: { value: "#eef0fb" },
      hairline: { value: "#e6e6e8" },
      hairlineStrong: { value: "#d4d4d8" },
      bg: { value: "#fafafa" },
      surface: { value: "#ffffff" },
      surfaceMuted: { value: "#fbfbfc" },
      text: { value: "#18181b" },
      textMuted: { value: "#71717a" },
      textFaint: { value: "#a1a1aa" },
      success: { value: "#22c55e" },
      warning: { value: "#f59e0b" },
      warningSoft: { value: "#fef3c7" },
      warningBorder: { value: "#fde68a" },
      warningText: { value: "#92400e" },
      danger: { value: "#ef4444" },
      cellEmpty: { value: "#f4f4f5" },
      cellFilled: { value: "#5e6ad2" },
      cellQueued: { value: "#eef0fb" },
      cellQueuedBorder: { value: "#5e6ad2" },
      cellReserved: { value: "#e4e4e7" },
      cellReservedStripe: { value: "#c4c4c8" },
    },
  },
  fonts: {
    linearMono: {
      value: '"JetBrains Mono", ui-monospace, "SF Mono", Menlo, monospace',
    },
  },
});

const semanticTokens = defineSemanticTokens({
  colors: {
    ui: {
      accent: { value: "{colors.linear.accent}" },
      accentHover: { value: "{colors.linear.accentHover}" },
      accentSoft: { value: "{colors.linear.accentSoft}" },
      border: { value: "{colors.linear.hairline}" },
      borderStrong: { value: "{colors.linear.hairlineStrong}" },
      surface: { value: "{colors.linear.surface}" },
      surfaceMuted: { value: "{colors.linear.surfaceMuted}" },
      bg: { value: "{colors.linear.bg}" },
      text: { value: "{colors.linear.text}" },
      textMuted: { value: "{colors.linear.textMuted}" },
      textFaint: { value: "{colors.linear.textFaint}" },
      success: { value: "{colors.linear.success}" },
      warning: { value: "{colors.linear.warning}" },
      warningSoft: { value: "{colors.linear.warningSoft}" },
      warningBorder: { value: "{colors.linear.warningBorder}" },
      warningText: { value: "{colors.linear.warningText}" },
      danger: { value: "{colors.linear.danger}" },
    },
    cell: {
      empty: { value: "{colors.linear.cellEmpty}" },
      filled: { value: "{colors.linear.cellFilled}" },
      queued: { value: "{colors.linear.cellQueued}" },
      queuedBorder: { value: "{colors.linear.cellQueuedBorder}" },
      reserved: { value: "{colors.linear.cellReserved}" },
      reservedStripe: { value: "{colors.linear.cellReservedStripe}" },
    },
  },
});

const config = defineConfig({
  theme: {
    tokens,
    semanticTokens,
    slotRecipes: {
      card: cardRecipe,
      table: tableRecipe,
      dialog: dialogRecipe,
    },
  },
});

export const system = createSystem(defaultConfig, config);
