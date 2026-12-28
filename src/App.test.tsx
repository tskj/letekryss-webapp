import { act, fireEvent, render, waitFor } from "@testing-library/react";
import { App } from "./App";

// a board where every cell is 10px, so a point tells which cell it's on
const size = 10;
const cell_at = (x: number, y: number) =>
  document.querySelector(
    `[data-i="${Math.floor(x / size)}"][data-j="${Math.floor(y / size)}"]`
  );
const cell = (i: number, j: number) => cell_at(i * size + 5, j * size + 5)!;
const point = (i: number, j: number) => ({
  clientX: i * size + 5,
  clientY: j * size + 5,
});

const board = Array.from({ length: 15 }, () => "ABCDEFGHIJKLMNO".split(""));
const date = "2026-12-24";
const saved_selections = () =>
  JSON.parse(localStorage.getItem("selection" + date) ?? "[]");

beforeEach(() => {
  localStorage.clear();
  global.fetch = jest.fn((url: string) =>
    Promise.resolve({
      ok: true,
      json: () =>
        Promise.resolve(
          url.includes("/daily-board")
            ? { board, rows: 15, columns: 15, date }
            : { correct: [] }
        ),
    })
  ) as any;
  document.elementFromPoint = (x: number, y: number) => cell_at(x, y);
  jest
    .spyOn(Element.prototype, "getBoundingClientRect")
    .mockImplementation(function (this: Element) {
      const i = Number(this.getAttribute("data-i"));
      const j = Number(this.getAttribute("data-j"));
      return {
        x: i * size,
        y: j * size,
        left: i * size,
        top: j * size,
        right: (i + 1) * size,
        bottom: (j + 1) * size,
        width: size,
        height: size,
      } as DOMRect;
    });
});

afterEach(() => {
  jest.restoreAllMocks();
});

// the touchend waits a tick before it looks under the finger
const settle = () => act(() => new Promise((done) => setTimeout(done, 10)));

const drag = async (from: [number, number], to: [number, number]) => {
  fireEvent.touchStart(cell(...from), { touches: [point(...from)] });
  fireEvent.touchEnd(cell(...from), { changedTouches: [point(...to)] });
  await settle();
};

const loaded = async () => {
  render(<App />);
  // the board is in once its answers have been asked for
  await waitFor(() =>
    expect(
      (global.fetch as jest.Mock).mock.calls.some(([url]) =>
        url.includes("/check-solution/" + date)
      )
    ).toBe(true)
  );
};

test("a drag marks the word from where it started to where it was let go", async () => {
  await loaded();
  await drag([1, 13], [5, 9]);
  expect(saved_selections()).toEqual([
    [
      { i: 1, j: 13 },
      { i: 5, j: 9 },
    ],
  ]);
});

test("a touch the browser takes over doesn't leave its start for the next drag", async () => {
  await loaded();

  // ios cancels the touch when it takes the gesture for itself
  fireEvent.touchStart(cell(14, 3), { touches: [point(14, 3)] });
  fireEvent.touchCancel(cell(14, 3), { changedTouches: [point(5, 3)] });

  await drag([1, 13], [5, 9]);
  expect(saved_selections()).toEqual([
    [
      { i: 1, j: 13 },
      { i: 5, j: 9 },
    ],
  ]);
});

test("pinching the board marks nothing", async () => {
  await loaded();

  fireEvent.touchStart(cell(2, 2), { touches: [point(2, 2)] });
  fireEvent.touchStart(cell(6, 6), { touches: [point(2, 2), point(6, 6)] });
  fireEvent.touchEnd(cell(2, 2), { changedTouches: [point(0, 0)] });
  fireEvent.touchEnd(cell(6, 6), { changedTouches: [point(9, 9)] });
  await settle();

  expect(saved_selections()).toEqual([]);
});
