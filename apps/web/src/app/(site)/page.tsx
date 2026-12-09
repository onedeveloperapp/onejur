import Link from "next/link";

export default function Home() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-2xl flex-col justify-center gap-6 px-6">
      <h1 className="text-3xl font-semibold">Onejuri</h1>
      <p className="text-neutral-600">A automação com IA do escritório de contencioso de massa. O site chega com F8.</p>
      <Link href="/entrar" className="font-medium underline">
        Entrar
      </Link>
    </main>
  );
}
