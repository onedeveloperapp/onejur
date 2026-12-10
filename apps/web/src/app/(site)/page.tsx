import { ButtonLink } from "../../ui/button.tsx";
import { Logo } from "../../ui/logo.tsx";

export default function Home() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-2xl flex-col justify-center gap-6 px-6">
      <Logo />
      <h1 className="text-text-primary-dark text-3xl font-extrabold">
        A automação com IA do escritório de contencioso de massa.
      </h1>
      <p className="text-text-secondary-dark">O site chega com F8.</p>
      <ButtonLink href="/entrar" className="self-start">
        Entrar
      </ButtonLink>
    </main>
  );
}
