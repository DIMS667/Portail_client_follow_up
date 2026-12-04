import {defineConfig} from "vite";
import react from "@vitejs/plugin-react";
export default defineConfig({
  publicDir:false,
  base:"/saisie-client/",
  plugins:[react()],
  build:{outDir:"dist-saisie",emptyOutDir:true,rollupOptions:{input:"saisie-client.html"}},
});
