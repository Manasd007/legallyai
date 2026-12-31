import { Finder } from "@/components/home/Finder";
import { Hero } from "@/components/home/Hero";
import { OpenPage } from "@/components/home/OpenPage";
import { SortShelf } from "@/components/home/SortShelf";
import { Tools } from "@/components/home/Tools";
import { TryShelf } from "@/components/home/TryShelf";
import { Footer } from "@/components/site/Footer";
import { EXAMPLES } from "@/lib/examples";
import { booksOf } from "@/lib/library";

export default function Home() {
  const [dismissal] = EXAMPLES;
  const books = booksOf(dismissal.matches);
  const opened = books.find((book) => book[1] === dismissal.plate.citation)!;
  return (
    <>
      <main>
        <Hero />
        <TryShelf />
        <SortShelf books={books} />
        <OpenPage book={opened} />
        <Tools />
        <Finder />
      </main>
      <Footer />
    </>
  );
}
