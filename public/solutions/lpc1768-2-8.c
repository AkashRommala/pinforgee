/* Reference solution: Module 2 test, a button-driven LED chaser.
   LEDs on P1.18, P1.19, P1.20, P1.21 (through resistors to GND), button on P1.22 to GND (internal pull-up).
   Each press moves the light one LED on (after P1.21 it goes back to P1.18). The button bounces, so a press only counts
   when the pin is still low 20 ms after the first falling edge, and the next press needs a release first. */
#include <stdint.h>
#include "lpc17xx.h"

#define LEDS   (0xFu << 18)
#define BTN    (1u << 22)

static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }
static void delay_ms(uint32_t n) { uint32_t t = ms; while (ms - t < n); }

static void show(int i) {
    LPC_GPIO1->FIOCLR = LEDS;
    LPC_GPIO1->FIOSET = 1u << (18 + i);
}

int main(void) {
    LPC_GPIO1->FIODIR |= LEDS;                      /* P1.18 - P1.21 outputs */
    LPC_GPIO1->FIODIR &= ~BTN;                      /* P1.22 input (pull-up is the reset default) */
    SysTick->LOAD = 4000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;   /* 1 ms at 4 MHz */
    int led = 0;
    show(led);
    for (;;) {
        if (!(LPC_GPIO1->FIOPIN & BTN)) {           /* pressed (low)? */
            delay_ms(20);                           /* let it settle */
            if (!(LPC_GPIO1->FIOPIN & BTN)) {
                led = (led + 1) & 3;
                show(led);
                while (!(LPC_GPIO1->FIOPIN & BTN)); /* wait for the release */
                delay_ms(20);                       /* and let the release settle */
            }
        }
    }
}
