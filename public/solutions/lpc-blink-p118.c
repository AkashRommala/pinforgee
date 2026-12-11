/* Reference solution: short lab, blink P1.18 with registers only (toggle every 500 ms with FIOPIN). CCLK = 4 MHz. */
#include <stdint.h>
#include "lpc17xx.h"

static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }

int main(void) {
    LPC_GPIO1->FIODIR |= 1u << 18;
    SysTick->LOAD = 4000 - 1;
    SysTick->VAL = 0;
    SysTick->CTRL = 7;
    uint32_t next = 500;
    for (;;) {
        if (ms >= next) {
            next += 500;
            LPC_GPIO1->FIOPIN ^= 1u << 18;  /* toggle */
        }
    }
}
