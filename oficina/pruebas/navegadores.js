// navegadores.js - v648: qué navegador usan las pruebas de la página. NUNCA Edge: Windows 11 enseña en Alt+Tab las pestañas de
// Edge aunque vaya en --headless=new (26/11: «(4) Oficina de las IAs y 1 página más - Personal: Microsoft Edge» salía con las
// suites corriendo). Por orden: chrome-headless-shell (el headless de siempre, sin ventanas de verdad; el de Playwright si está),
// Chrome, el Chromium de Playwright y Brave. Siempre con --user-data-dir temporal: el perfil real de nadie se toca.
// No es un fichero de casos (exporta un objeto, no una función). La comprobación de que no sale ninguna ventana: sin-ventanas.js.
"use strict";
const fs = require("fs"), path = require("path"), os = require("os");

// los de Playwright (%LOCALAPPDATA%\ms-playwright\<nombre>-<versión>\<carpeta>\<exe>), el más nuevo primero
function playwright(prefijo, carpeta, exe) {
  const base = process.env.LOCALAPPDATA ? path.join(process.env.LOCALAPPDATA, "ms-playwright") : path.join(os.homedir(), ".cache", "ms-playwright");
  let dirs = []; try { dirs = fs.readdirSync(base).filter((d) => d.startsWith(prefijo + "-")).sort((a, b) => Number(b.split("-").pop()) - Number(a.split("-").pop())); } catch (e) {}
  return dirs.map((d) => path.join(base, d, carpeta, exe));
}
const win = process.platform === "win32";
const SHELL = win ? playwright("chromium_headless_shell", "chrome-headless-shell-win64", "chrome-headless-shell.exe") : playwright("chromium_headless_shell", "chrome-headless-shell-linux64", "chrome-headless-shell");
const COMPLETOS = [
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe", "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
  ...(process.env.LOCALAPPDATA ? [path.join(process.env.LOCALAPPDATA, "Google", "Chrome", "Application", "chrome.exe")] : []),
  ...(win ? playwright("chromium", "chrome-win64", "chrome.exe") : playwright("chromium", "chrome-linux", "chrome")),
  "C:\\Program Files\\BraveSoftware\\Brave-Browser\\Application\\brave.exe",
  ...(process.env.LOCALAPPDATA ? [path.join(process.env.LOCALAPPDATA, "BraveSoftware", "Brave-Browser", "Application", "brave.exe")] : []),
  "/usr/bin/google-chrome", "/usr/bin/chromium", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"];
const NAVS = [...SHELL, ...COMPLETOS];
const esEdge = (f) => /msedge/i.test(String(f));
const navegador = () => NAVS.find((f) => !esEdge(f) && fs.existsSync(f));
// para lo que el headless-shell no tiene (instalar la PWA, beforeinstallprompt): un Chrome/Chromium/Brave entero, también sin ventana
const navegadorCompleto = () => COMPLETOS.find((f) => !esEdge(f) && fs.existsSync(f));
// el modo sin ventana: chrome-headless-shell ya lo es (no lleva --headless); los demás, el headless nuevo
const HEADLESS = "--headless=new";
const sinVentana = (nav) => /headless-shell/i.test(String(nav)) ? [] : [HEADLESS];

module.exports = { NAVS, COMPLETOS, navegador, navegadorCompleto, sinVentana, esEdge };
