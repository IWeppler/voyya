"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";

import cancel from "@/images/landing/cancelar.webp";
import cart from "@/images/landing/carrito.webp";
import chat from "@/images/landing/chat.webp";
import confirmation from "@/images/landing/confirmado.webp";
import status from "@/images/landing/estado.webp";
import home from "@/images/landing/inicio.webp";
import map from "@/images/landing/mapa.webp";
import menu from "@/images/landing/menu.webp";

import styles from "./order-demo.module.css";

const steps = [
  { title: "Elegí dónde pedir", label: "Inicio", images: [home], duration: 3200 },
  { title: "Explorá el menú", label: "Heladería", images: [menu], duration: 3300 },
  { title: "Armá tu pedido", label: "Retiro en local", images: [cart], duration: 3300 },
  { title: "Seguí el envío", label: "Ejemplo con envío", images: [map, status, chat, cancel], duration: 4000 },
];
const checkout = 2;
const confirmationMs = 850;

export function OrderDemo() {
  const phone = useRef<HTMLButtonElement>(null);
  const startX = useRef<number | null>(null);
  const swiped = useRef(false);
  const pauseAfterConfirmation = useRef(false);
  const [index, setIndex] = useState(0);
  const [confirmed, setConfirmed] = useState(false);
  const [paused, setPaused] = useState(false);
  const [visible, setVisible] = useState(false);
  const [reduced, setReduced] = useState(false);
  const step = steps[index];
  const running = visible && !paused;

  useEffect(() => {
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    function updateMotion() {
      setReduced(motion.matches);
      if (motion.matches) setPaused(true);
    }
    let inView = false;
    function updateVisibility() {
      setVisible(inView && !document.hidden);
    }
    const observer = new IntersectionObserver(([entry]) => {
      inView = entry.intersectionRatio >= 0.55;
      updateVisibility();
    }, { threshold: 0.55 });
    observer.observe(phone.current!);
    updateMotion();
    motion.addEventListener("change", updateMotion);
    document.addEventListener("visibilitychange", updateVisibility);
    return () => {
      observer.disconnect();
      motion.removeEventListener("change", updateMotion);
      document.removeEventListener("visibilitychange", updateVisibility);
    };
  }, []);

  function select(next: number) {
    pauseAfterConfirmation.current = false;
    setConfirmed(false);
    setIndex((next + steps.length) % steps.length);
  }

  function advance(manual = false) {
    if (index === checkout && !confirmed) {
      // La confirmación cierra el carrito. En modo manual, detenerse al llegar al mapa.
      pauseAfterConfirmation.current = manual;
      setPaused(false);
      setConfirmed(true);
      return;
    }
    setPaused(manual || pauseAfterConfirmation.current);
    select(index + 1);
  }

  function manual(next: number) {
    setPaused(true);
    select(next);
  }

  function previous() {
    manual(confirmed ? checkout : index - 1);
  }

  return (
    <section className={styles.demo} id="app" aria-label="Demostración de Voyya"
      onKeyDown={(event) => {
        if (event.key === "ArrowLeft") previous();
        if (event.key === "ArrowRight") advance(true);
      }}>
      <div className={styles.inner}>
        <div className={styles.stage}>
          <button
            ref={phone}
            className={styles.phone}
            aria-label={index === checkout && !confirmed ? "Confirmar pedido de ejemplo" : "Ver siguiente pantalla"}
            onPointerDown={(event) => {
              swiped.current = false;
              startX.current = event.clientX;
              event.currentTarget.setPointerCapture(event.pointerId);
            }}
            onPointerCancel={() => { startX.current = null; }}
            onPointerUp={(event) => {
              if (startX.current === null) return;
              const distance = event.clientX - startX.current;
              startX.current = null;
              if (Math.abs(distance) > 34) {
                swiped.current = true;
                if (distance > 0) previous();
                else advance(true);
              }
            }}
            onClick={(event) => {
              if (event.detail && swiped.current) return;
              advance(true);
            }}>
            {steps.map((item, i) => (
              <span key={item.title} className={styles.slide} data-show={i === index && !confirmed}>
                {item.images.map((image) => <Image key={image.src} src={image} alt="" unoptimized />)}
              </span>
            ))}
            <span className={styles.slide} data-show={confirmed} data-confirmation>
              <Image src={confirmation} alt="" loading="eager" unoptimized />
            </span>
            {!confirmed && index <= checkout && !reduced && (
              <span key={index} className={styles.tap} data-step={index}
                data-paused={paused}
                style={{ animationDelay: `${step.duration - 550}ms`, animationPlayState: running ? "running" : "paused" }} />
            )}
          </button>
        </div>
        <div className={styles.steps}>
          <h2>Así de fácil.</h2>
          <div className={styles.list}>
            {steps.map((item, i) => (
              <button key={item.title} className={styles.step} aria-label={item.title} aria-pressed={i === index}
                onClick={() => manual(i)}>
                <span>{item.title}</span>
                {i === index && (
                  <i key={String(confirmed)} aria-hidden className={styles.timer} data-confirmed={confirmed}
                    style={{
                      animationDuration: `${confirmed ? confirmationMs : step.duration}ms`,
                      animationPlayState: running ? "running" : "paused",
                    }}
                    onAnimationEnd={() => advance()} />
                )}
              </button>
            ))}
          </div>
          <p className={styles.title}>{step.title}</p>
          <div className={styles.controls}>
            <span>{index + 1} / {steps.length} · {confirmed ? "Pedido confirmado" : step.label}</span>
            <button aria-label="Anterior" onClick={previous}>←</button>
            <button className={styles.play} aria-label={paused ? "Reproducir" : "Pausar"}
              onClick={() => setPaused(!paused)}>{paused ? "▶" : "Ⅱ"}</button>
            <button aria-label="Siguiente" onClick={() => advance(true)}>→</button>
          </div>
        </div>
      </div>
    </section>
  );
}
