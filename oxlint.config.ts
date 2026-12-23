import { defineConfig } from "oxlint"
import { base, typescript } from "@day-mon/oxlint-config"

export default defineConfig({ extends: [base, typescript] })
