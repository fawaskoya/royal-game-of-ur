import { SiteShell, A, H2 } from "@/components/site/SiteShell";
import { JsonLd, breadcrumb } from "@/lib/site/jsonld";
import { pageMeta } from "@/lib/site/meta";
export const metadata = pageMeta(
  "/classroom",
  "Royal Game of Ur Classroom Activity | Free Lesson Plan",
  "Teach probability and ancient Mesopotamia in 30 minutes with a playable board, a printable alternative and a four-dice probability experiment.",
);
export default function Lesson() {
  return (
    <SiteShell
      title="The Royal Game of Ur in the classroom"
      intro="A 30-minute activity for pairs. Explore how chance and strategy shaped a race game from ancient Mesopotamia."
    >
      <JsonLd data={breadcrumb("/classroom", "Classroom")} />
      <JsonLd data={{
        "@context":"https://schema.org", "@type":"LearningResource", name:"The Royal Game of Ur in the classroom",
        url:"https://royalgameofur.app/classroom", learningResourceType:"Lesson plan", timeRequired:"PT30M",
        inLanguage:"en", isAccessibleForFree:true, teaches:["Probability","Ancient Mesopotamia"]
      }}/>
      <p>
        Use one device per pair in two-player mode, or a <A href="/printable-board">printed board</A>, seven counters
        per colour and four fair coins. No student accounts are needed.
      </p>
      <H2>5 minutes · Read the board</H2>
      <p>
        Look at the <A href="/history">history of the board</A>. Which clues come from the object itself? Which rules
        would be hard to infer from the squares alone? Trace one route through the shared lane in the{" "}
        <A href="/#learn">guided game</A>.
      </p>
      <H2>10 minutes · Predict and test</H2>
      <p>
        Which is more likely, rolling two or four? Toss four coins together 16 times. Each head counts as one marked
        tip. One student tosses while the other tallies, then swap after eight throws.
      </p>
      <table className="w-full text-center">
        <caption>Four-coin results</caption>
        <thead>
          <tr>
            <th>Heads</th>
            {[0, 1, 2, 3, 4].map((n) => (
              <th key={n}>{n}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          <tr>
            <th>Our tally</th>
            {[0, 1, 2, 3, 4].map((n) => (
              <td key={n}>___</td>
            ))}
          </tr>
          <tr>
            <th>Expected in 16</th>
            {[1, 4, 6, 4, 1].map((n, i) => (
              <td key={i}>{n}</td>
            ))}
          </tr>
        </tbody>
      </table>
      <p>
        Pool the class totals. Why are there six ways to get two heads and just one way to get four? Ask each pair to
        list the six arrangements.
      </p>
      <H2>10 minutes · Play in pairs</H2>
      <p>
        Choose <A href="/#pair">two players on one screen</A>. After each roll, tap a reserve stack to enter a piece or
        choose a highlighted piece. Stop after ten minutes, even if neither player has won. Describe a turn when you had
        two legal choices.
      </p>
      <H2>5 minutes · Exit question</H2>
      <p>
        Your piece is on square 9. Opposing pieces are on 6 and 7. What is the chance that a capture is available next
        roll? What changes on square 8?
      </p>
      <details>
        <summary>Teacher answer</summary>
        <p>
          A roll of 3 or 2 reaches square 9. That gives 4 + 6 = 10 of 16 outcomes, or 62.5%. Square 8 is protected. Try
          other positions in the <A href="/strategy#odds">capture calculator</A>.
        </p>
      </details>
    </SiteShell>
  );
}
