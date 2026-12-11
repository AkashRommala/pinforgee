/* Reference solution: short lab, print "Hello, PinForge!" over UART0 at 9600 baud, 8N1.
   PCLK = CCLK / 4 = 1 MHz at reset: 1e6 / (16 * 6 * (1 + 1/12)) = 9615 baud (0.2 % off). */
#include <stdint.h>
#include "lpc17xx.h"

static void uart0_init(void) {
    LPC_PINCON->PINSEL0 = (LPC_PINCON->PINSEL0 & ~(0xFu << 4)) | (1u << 4) | (1u << 6);   /* P0.2 = TXD0, P0.3 = RXD0 */
    LPC_UART0->LCR = LCR_DLAB | 3;                  /* 8 data bits, no parity, 1 stop bit; open the divisor latch */
    LPC_UART0->DLL = 6;
    LPC_UART0->DLM = 0;
    LPC_UART0->FDR = (12u << 4) | 1;                /* MULVAL = 12, DIVADDVAL = 1 */
    LPC_UART0->LCR = 3;                             /* close the latch */
    LPC_UART0->FCR = 7;                             /* FIFOs on and cleared */
}
static void putc_(char c) { while (!(LPC_UART0->LSR & LSR_THRE)); LPC_UART0->THR = c; }
static void puts_(const char *s) { while (*s) putc_(*s++); }

int main(void) {
    uart0_init();
    puts_("Hello, PinForge!\r\n");
    for (;;);
}
