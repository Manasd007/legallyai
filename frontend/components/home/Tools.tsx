import Link from "next/link";

const TOOLS = [
  {
    name: "Case assessment",
    href: "/workspace/assess",
    cover: "k0",
    give: "What happened, in your own words. Say which side you are on if you know.",
    get: "How similar appeals ended, what helps you and what hurts you, and what would make your case stronger, with the judgments behind it.",
  },
  {
    name: "Reading a document",
    href: "/workspace/assess",
    cover: "k2",
    give: "A notice, order or contract as a PDF, Word file or photo, up to 10 MB. Scans in Hindi work too.",
    get: "Where it leaves you, the deadlines in it, the amounts and names, and what the legal words mean.",
  },
  {
    name: "Legal research",
    href: "/workspace/ask",
    cover: "k1",
    give: "A question about Indian law. You can keep asking follow-ups.",
    get: "An answer with the judgments it cites, each one a click from the full text.",
  },
  {
    name: "Statute finder",
    href: "/workspace/law",
    cover: "k3",
    give: "A set of facts, such as a bounced cheque or a deposit that was never returned.",
    get: "The Acts and sections that may apply, what each one says, and judgments that deal with them.",
  },
];

export function Tools() {
  return (
    <section className="page-width pb-[clamp(56px,8vw,120px)]">
      <h2 className="max-w-[16em] text-[clamp(34px,4.6vw,72px)] leading-[1.02]">What you give it, and what you get back.</h2>
      <p className="mt-4 max-w-[40rem] text-soft">
        You only write the facts once. They stay with the matter when you move from one tool to the next.
      </p>
      <ul className="mt-10">
        {TOOLS.map((tool) => (
          <li key={tool.name}>
            <Link href={tool.href} className="tool-row">
              <h3 className={`volume-flat ${tool.cover} tool-spine`}>{tool.name}</h3>
              <p className="lg:py-6">
                <span className="block text-[15px] font-semibold text-soft">You give</span>
                {tool.give}
              </p>
              <p className="pb-8 lg:py-6">
                <span className="block text-[15px] font-semibold text-soft">You get</span>
                {tool.get}
              </p>
            </Link>
          </li>
        ))}
      </ul>
      <p className="mt-5 max-w-[40rem] text-soft">
        Where you see a microphone you can speak instead of typing, and the conversation is written up for you.
      </p>
    </section>
  );
}
