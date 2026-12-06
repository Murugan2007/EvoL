import Link from "next/link";
import { redirect } from "next/navigation";
import { getProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PrintButton } from "../certificate/[id]/PrintButton";

export const metadata = { title: "Electronics & IoT placement cheat sheet", robots: { index: false } };

const Table = ({ head, rows }: { head: string[]; rows: string[][] }) => (
  <table className="w-full border-collapse text-[12.5px]">
    <thead><tr>{head.map((h) => <th key={h} className="border border-line bg-tint px-2 py-1 text-left font-bold">{h}</th>)}</tr></thead>
    <tbody>{rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j} className={`border border-line px-2 py-1 align-top ${j === 0 ? "font-semibold" : ""}`}>{c}</td>)}</tr>)}</tbody>
  </table>
);
const H = ({ children }: { children: React.ReactNode }) => <h2 className="mb-1.5 mt-5 break-after-avoid text-[15px] font-extrabold text-evol">{children}</h2>;

export default async function CheatSheet() {
  const me = await getProfile();
  if (!me) redirect("/login?next=/cheatsheet");
  if (me.role !== "admin") {
    // only learners of a course that offers this sheet (set in Admin → Courses)
    const supabase = await createClient();
    const { data: regs } = await supabase.from("registrations").select("batch_id").eq("user_id", me.id).eq("status", "approved");
    const ids = (regs ?? []).map((r) => r.batch_id);
    const { data: offered } = ids.length ? await supabase.from("batches").select("id").in("id", ids).eq("resource_path", "builtin").limit(1) : { data: [] };
    if (!offered?.length) redirect("/");
  }
  return (
    <main className="mx-auto max-w-3xl px-4 py-6 text-[13.5px] leading-snug print:max-w-none print:p-0">
      <style>{`@page{size:A4;margin:14mm}@media print{.noprint{display:none!important}h2,table{break-inside:avoid}}`}</style>
      <div className="noprint mb-4 flex items-center justify-between gap-3">
        <Link href="/" className="text-sm font-semibold text-evol">‹ Back</Link>
        <PrintButton />
      </div>
      <h1 className="text-2xl font-extrabold tracking-tight">Electronics &amp; IoT cheat sheet</h1>
      <p className="text-muted">Evol · quick reference for interviews, labs and your first builds</p>

      <H>1. The three laws you’ll use daily</H>
      <Table head={["Rule", "Formula", "Example"]} rows={[
        ["Ohm’s law", "V = I × R", "5 V across 250 Ω → 20 mA"],
        ["Power", "P = V × I = I²R", "100 Ω at 50 mA → 0.25 W (use a ½ W resistor)"],
        ["Series resistors", "R = R1 + R2 + …", "1 k + 2.2 k = 3.2 k"],
        ["Parallel resistors", "1/R = 1/R1 + 1/R2", "1 k ∥ 1 k = 500 Ω"],
        ["Voltage divider", "Vout = Vin × R2 / (R1 + R2)", "5 V, 10 k + 10 k → 2.5 V"],
        ["LED resistor", "R = (Vsupply − Vled) / I", "5 V, red LED 2 V, 15 mA → 200 Ω (use 220 Ω)"],
      ]} />

      <H>2. Resistor colour code</H>
      <Table head={["Colour", "Black", "Brown", "Red", "Orange", "Yellow", "Green", "Blue", "Violet", "Grey", "White"]} rows={[["Digit", "0", "1", "2", "3", "4", "5", "6", "7", "8", "9"]]} />
      <p className="mt-1 text-muted">Bands 1–2 = digits, band 3 = multiplier (number of zeros), last band = tolerance (gold 5%, silver 10%). Example: brown-black-red = 1 0 00 = 1 kΩ.</p>

      <H>3. Components in one line each</H>
      <Table head={["Part", "What it does", "Remember"]} rows={[
        ["Resistor", "Limits current", "Always use one with an LED"],
        ["Capacitor", "Stores charge, smooths noise", "Electrolytic has polarity (long leg +)"],
        ["Diode / LED", "One-way current", "LED long leg = anode (+)"],
        ["Transistor (BJT/MOSFET)", "Switch or amplifier", "Use it to drive motors/relays; the MCU pin can’t"],
        ["Relay", "Switch with an electromagnet", "Needs a flyback diode across the coil"],
        ["Crystal / oscillator", "Stable clock", "MCU timing depends on it"],
        ["Voltage regulator", "Steady output voltage", "7805 = 5 V, AMS1117-3.3 = 3.3 V"],
      ]} />

      <H>4. Communication protocols</H>
      <Table head={["", "UART", "I²C", "SPI"]} rows={[
        ["Wires", "TX, RX (+GND)", "SDA, SCL (+GND)", "MOSI, MISO, SCK, CS"],
        ["Devices", "2 (point to point)", "Many (each has an address)", "Many (one CS pin each)"],
        ["Clock", "No (both agree on baud rate)", "Yes, shared", "Yes, shared"],
        ["Speed", "9600–115200 baud typical", "100 kHz / 400 kHz", "Several MHz+"],
        ["Needs", "Matching baud rate", "Pull-up resistors (≈4.7 kΩ)", "Fastest, most wires"],
        ["Common parts", "GPS, GSM, serial monitor", "OLED, MPU6050, BMP280", "SD card, TFT, LoRa (SX1278)"],
      ]} />

      <H>5. Microcontroller quick facts</H>
      <Table head={["Board", "Logic level", "Good to know"]} rows={[
        ["Arduino Uno (ATmega328P)", "5 V", "6 analog inputs (10-bit), keep each pin under ~20 mA"],
        ["ESP32-C3", "3.3 V", "RISC-V, Wi-Fi + Bluetooth LE, built-in USB. Never feed 5 V into a GPIO. Keep each pin under ~20 mA"],
        ["Mixing 5 V and 3.3 V", "—", "Use a level shifter or a voltage divider on the 5 V → 3.3 V signal line"],
      ]} />

      <H>6. Debugging checklist (when it “doesn’t work”)</H>
      <ol className="list-decimal space-y-0.5 pl-5">
        <li>Is it powered? Measure the supply with a multimeter at the board, not at the source.</li>
        <li>Common ground: every board and sensor must share GND.</li>
        <li>Check wiring against the pinout once more (TX goes to RX, not TX).</li>
        <li>Print to the Serial Monitor at each step so you know where it stops.</li>
        <li>Same baud rate on both sides? Right I²C address (scan for it)?</li>
        <li>Change one thing at a time. Test the part alone with the simplest example.</li>
      </ol>

      <H>7. Interview questions you should be able to answer</H>
      <Table head={["Question", "Short answer"]} rows={[
        ["Why a resistor with an LED?", "To limit current; otherwise the LED (or the pin) burns out."],
        ["Pull-up vs pull-down?", "They hold an input at a known level (high or low) when nothing is driving it."],
        ["What is debouncing?", "Ignoring the rapid on/off flicker when a mechanical switch changes state."],
        ["UART vs I²C vs SPI?", "See section 4: UART 2 devices, I²C many devices on 2 wires, SPI fastest with a CS per device."],
        ["What is PWM and where is it used?", "Switching on/off fast; the duty cycle sets the average power. Used for LED dimming, motor speed, servos."],
        ["Analog vs digital signal?", "Analog varies continuously; digital is only high or low. An ADC converts analog to digital numbers."],
        ["Why can’t a GPIO drive a motor directly?", "Not enough current, and a motor gives back voltage spikes. Use a transistor/driver and a flyback diode."],
        ["What does an ADC’s resolution mean?", "10-bit = 1024 steps; 12-bit = 4096 steps across the reference voltage."],
        ["What is an interrupt?", "A hardware signal that pauses the main code to run a short handler immediately."],
        ["Explain a project you built.", "Problem → what you built → what broke → how you fixed it → what you’d improve."],
      ]} />
      <p className="mt-5 text-center text-xs text-muted">Made by Evol · evolindia.vercel.app</p>
    </main>
  );
}
