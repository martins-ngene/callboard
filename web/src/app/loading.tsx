import { Header } from "./shared";
export default function Loading() {
  return (
    <>
      <Header />
      <main
        className="wrap loading"
        role="status"
        aria-label="Loading Callboard"
      >
        <div />
        <div />
        {[1, 2, 3, 4, 5].map((i) => (
          <section key={i}>
            <div />
            <div />
          </section>
        ))}
      </main>
    </>
  );
}
