---
title: formatting-example
user_title: Formatting Example
published: December 22, 2026
updated: null
tags: example
draft: true
---

This is a fake post that shows everything a real one can use. Text can be **bold**, *italic*, ~~crossed out~~, `inline code`, or a [link](https://cu-webring.org/).

## Images

![Rows of white paper lanterns with black lettering, lit up at night](/gallery/P4290106-2048.webp "One image with a caption. Captions can have *italics* and [links](/gallery) too.")

Two images side by side:

![A white castle turret above a moat](/gallery/P1010214-800.webp "Left caption")
![A white castle turret above a moat, repeated](/gallery/P1010214-800.webp "Right caption")

An image without a caption:

![Colourful paper lanterns glowing in the dark](/gallery/DSC06740-2048.webp)

## Video

![Handheld cardboard rocket launcher](https://www.youtube.com/shorts/t1lcQIdJ1OM "An embedded YouTube Short. Normal videos fill the full width.")

## Table

| Part of SPUT's leg | Symbol | Length (mm) |
|---|:---:|---:|
| Hip offset | $a_1$ | 10.0 |
| Hip to thigh | $l_1$ | 60.6 |
| Thigh | $l_2$ | 111.1 |
| Shin | $l_4$ | 118.1 |

## Lists

1. First step
2. Second step
   - A detail
   - Another detail
3. Third step

A checklist:

- [x] Design the leg
- [x] Print the leg
- [ ] Stop breaking the leg

## Quotes and callouts

> A plain quote, for something someone else said.

> [!note]
> A callout, for something the reader shouldn't miss.

> [!warning] Custom title
> Callouts can have their own title, and **formatting** inside.

## Code

```python
import math

def shin_angle(d, l2=111.1, l4=118.1):
    """Knee angle that puts the foot d mm from the hip."""
    return math.pi - math.acos((l2**2 + l4**2 - d**2) / (2 * l2 * l4))
```

Press <kbd>Ctrl</kbd> + <kbd>C</kbd> to stop the robot.

## Math

The same formula, written inline as $D = \sqrt{A^2 + z^2}$ or on its own line:

$$
\theta_3 = \pi - \arccos \frac{l_2^2 + l_4^2 - D^2}{2\, l_2\, l_4}
$$

## Hidden details

<details>
<summary>Click to open</summary>

Good for long logs or side notes. Everything above works in here too.

</details>

---

### Smaller heading

#### Even smaller heading

That's everything. Delete `formatting-example.md` when you no longer need it.
