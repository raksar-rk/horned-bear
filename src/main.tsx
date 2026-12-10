import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Link, Route, Routes } from "react-router-dom";
import "@fontsource-variable/archivo/wdth.css";
import "@fontsource-variable/source-serif-4";
import "@fontsource-variable/source-serif-4/wght-italic.css";
import "@fontsource/ibm-plex-mono/400.css";
import "@fontsource/ibm-plex-mono/500.css";
import "@fontsource/ibm-plex-mono/600.css";
import "./styles/app.css";
import { Footer, Masthead } from "./components";
import { TickerTape } from "./terminal";
import Home from "./pages/Home";
import Debate from "./pages/Debate";
import Archive from "./pages/Archive";
import Method from "./pages/Method";
import Status from "./pages/Status";

function NotFound() {
  return <main id="main" className="wrap skeleton"><h1 className="h2">Page not found</h1><p><Link to="/">Search for a company</Link> or open the <Link to="/archive">archive</Link>.</p></main>;
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <a href="#main" className="sr-only">Skip to content</a>
      <Masthead />
      <TickerTape />
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/d/:id" element={<Debate />} />
        <Route path="/archive" element={<Archive />} />
        <Route path="/method" element={<Method />} />
        <Route path="/status" element={<Status />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
      <Footer />
    </BrowserRouter>
  </StrictMode>,
);
