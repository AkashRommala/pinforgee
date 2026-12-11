/* Reference solution: short lab, blink the onboard LED on PC13 with registers only. The Blue Pill LED is wired from 3.3 V to PC13,
   so PC13 low = LED on. 8 MHz from the internal RC (HSI) after reset. */
#include <stdint.h>
#include "stm32f1.h"

static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }
static void delay_ms(uint32_t n) { uint32_t t = ms; while (ms - t < n); }

int main(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPCEN;                     /* clock for port C */
    GPIOC->CRH = (GPIOC->CRH & ~(0xFu << 20)) | (0x2u << 20);   /* PC13: output, push-pull, 2 MHz */
    SysTick->LOAD = 8000 - 1;                               /* 1 ms at 8 MHz */
    SysTick->VAL = 0;
    SysTick->CTRL = 7;
    for (;;) {
        GPIOC->ODR ^= 1u << 13;
        delay_ms(250);
    }
}
