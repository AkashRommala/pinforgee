/* Reference solution: Lab 1.6, run at 100 MHz from PLL0 and blink P1.18 every 100 ms.
   12 MHz crystal -> PLL0 (M = 25, N = 2): FCCO = 2 * 25 * 12 MHz / 2 = 300 MHz -> CCLK = FCCO / 3 = 100 MHz. */
#include <stdint.h>
#include "lpc17xx.h"

static void pll0_feed(void) { LPC_SC->PLL0FEED = 0xAA; LPC_SC->PLL0FEED = 0x55; }

static void clock_100mhz(void) {
    LPC_SC->SCS = SCS_OSCEN;                        /* start the main oscillator (12 MHz crystal) */
    while (!(LPC_SC->SCS & SCS_OSCSTAT));           /* wait until it is stable */
    LPC_SC->FLASHCFG = (LPC_SC->FLASHCFG & 0x0FFF) | (4u << 12);   /* 5 CPU clocks per flash access: safe up to 100 MHz */
    if (LPC_SC->PLL0STAT & PLL0STAT_PLLC) { LPC_SC->PLL0CON = 1; pll0_feed(); }   /* disconnect if connected */
    LPC_SC->PLL0CON = 0; pll0_feed();               /* disable */
    LPC_SC->CLKSRCSEL = 1;                          /* PLL0 input = main oscillator */
    LPC_SC->PLL0CFG = (25 - 1) | ((2 - 1) << 16);   /* M = 25, N = 2 */
    pll0_feed();
    LPC_SC->PLL0CON = 1; pll0_feed();               /* enable */
    LPC_SC->CCLKCFG = 3 - 1;                        /* CCLK = FCCO / 3 */
    while (!(LPC_SC->PLL0STAT & PLL0STAT_PLOCK));   /* wait for lock */
    LPC_SC->PLL0CON = 3; pll0_feed();               /* enable and connect */
}

static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }

int main(void) {
    clock_100mhz();
    LPC_GPIO1->FIODIR |= 1u << 18;
    SysTick->LOAD = 100000 - 1;                     /* 1 ms at 100 MHz */
    SysTick->VAL = 0;
    SysTick->CTRL = 7;
    uint32_t next = 100;
    for (;;) {
        if (ms >= next) { next += 100; LPC_GPIO1->FIOPIN ^= 1u << 18; }
    }
}
