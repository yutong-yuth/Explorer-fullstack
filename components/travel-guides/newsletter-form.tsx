"use client";

import { ArrowRight, Loader2 } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function NewsletterForm() {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setMessage("");
    setError("");

    try {
      const response = await fetch("/api/newsletter", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const result = await response.json();
      if (!response.ok) {
        const detail = typeof result.error === "string" ? result.error : "Enter a valid email address.";
        setError(detail);
        return;
      }
      setMessage(result.message ?? "Thanks for subscribing.");
      setEmail("");
    } catch (requestError) {
      console.error("Newsletter signup request failed:", requestError);
      setError("Unable to subscribe right now. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <form onSubmit={handleSubmit} className="flex flex-col gap-3 sm:flex-row">
        <label htmlFor="newsletter-email" className="sr-only">Email address</label>
        <Input
          id="newsletter-email"
          type="email"
          autoComplete="email"
          required
          maxLength={254}
          placeholder="Your email address"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          className="h-12 border-white/20 bg-white/10 text-white placeholder:text-white/60"
        />
        <Button type="submit" variant="sunset" className="h-12 shrink-0" disabled={loading}>
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <>Sign me up <ArrowRight className="h-4 w-4" /></>}
        </Button>
      </form>
      {message && <p role="status" className="mt-3 text-sm text-emerald-200">{message}</p>}
      {error && <p role="alert" className="mt-3 text-sm text-red-200">{error}</p>}
    </div>
  );
}
