/* Reference solution: Lab 2.7, blink the LED on P1.18 (LED from P1.18 through a resistor to GND). CCLK = 4 MHz from the internal RC. */
#include <stdint.h>
#include "lpc17xx.h"

static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }

static void delay_ms(uint32_t n) { uint32_t t = ms; while (ms - t < n); }

int main(void) {
    LPC_GPIO1->FIODIR |= 1u << 18;          /* P1.18 output */
    SysTick->LOAD = 4000 - 1;               /* 1 ms at 4 MHz */
    SysTick->VAL = 0;
    SysTick->CTRL = 7;                      /* CCLK, interrupt, enable */
    for (;;) {
        LPC_GPIO1->FIOSET = 1u << 18;       /* LED on */
        delay_ms(250);
        LPC_GPIO1->FIOCLR = 1u << 18;       /* LED off */
        delay_ms(250);
    }
}
