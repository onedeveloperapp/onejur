/**
 * An invented firm for the tests: no real person, firm, number or address. The WhatsApp number is of a DDD that
 * exists with a line of zeros, and the domain is an example.
 */

import type { PageContent, SiteFacts } from "@onejur/site/types";

export function prado(): SiteFacts {
  return {
    firm: {
      name: "Prado Advocacia",
      city: "Goiânia",
      state: "GO",
      address: "Rua Exemplo, 100, sala 12, Setor Bueno, Goiânia, GO",
      postalCode: "74000-000",
      phone: "6230000000",
      email: "contato@prado-exemplo.adv.br",
      registration: "OAB/GO 9.999",
      cnpj: "00.000.000/0001-91",
      hours: "Segunda a sexta, das 9h às 18h",
    },
    brand: { logoPath: null, logoSize: null, colour: "#1F5F4A" },
    whatsapp: { number: "5562900000000", attendant: "Lia" },
    areas: [
      { id: "a1", name: "Direito do Consumidor", slug: "direito-do-consumidor" },
      { id: "a2", name: "Direito Trabalhista", slug: "direito-trabalhista" },
      { id: "a3", name: "Direito Previdenciário", slug: "direito-previdenciario" },
    ],
    team: [
      {
        id: "m1",
        name: "Ana Prado",
        title: "Sócia",
        registrations: ["OAB/GO 99.991"],
        areas: ["Consumidor", "Previdenciário"],
        photoPath: "/fotos/m1.jpg",
      },
      {
        id: "m2",
        name: "Diego Lima",
        title: "Advogado",
        registrations: ["OAB/GO 99.992"],
        areas: ["Trabalhista"],
        photoPath: null,
      },
    ],
    vacancies: [
      {
        id: "v1",
        slug: "advogado-trabalhista-junior",
        title: "Advogado ou advogada trabalhista júnior",
        city: null,
        mode: "presencial",
        description: "Atendimento e peças na área trabalhista.\n\nInscrição na OAB/GO ativa.",
        posted: "2026-12-01",
        validThrough: "2026-12-31",
        applyUrl: "https://one.example/vaga/tok123",
      },
    ],
    articles: [
      {
        id: "r1",
        slug: "quanto-tempo-demora-uma-acao-contra-o-banco",
        title: "Quanto tempo demora uma ação contra o banco",
        description: "Depende do juizado e do que o banco responde. Cada etapa e o que costuma vir em cada uma.",
        areaId: "a1",
        author: { name: "Ana Prado", registration: "OAB/GO 99.991" },
        published: "2026-12-05",
        updated: "2026-12-05",
        answer: "Depende do juizado e da resposta do banco.",
        sections: [{ question: "O que acontece primeiro?", answer: "A audiência de conciliação." }],
        sources: [
          { name: "Lei 9.099/1995", date: "1995-09-26", url: "https://www.planalto.gov.br/ccivil_03/leis/l9099.htm" },
        ],
      },
    ],
  };
}

export function homeContent(): PageContent {
  return {
    heading: "Advogados em Goiânia para consumidor, trabalho e previdência",
    lead: "O escritório atende quem mora em Goiânia e região. A primeira conversa é pelo WhatsApp.",
    summary: null,
    blocks: [
      {
        key: "como-funciona",
        kind: "steps",
        heading: "Como funciona",
        steps: [
          { title: "Você conta o que houve", text: "No WhatsApp do escritório, por texto ou áudio." },
          { title: "Envia os documentos", text: "Em foto ou PDF." },
        ],
      },
    ],
  };
}
