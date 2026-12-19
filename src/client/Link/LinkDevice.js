import React, { useContext, useEffect, useState } from "react";
import { AnimatePresence } from "motion/react";
import { IoLink, IoRefresh } from "react-icons/io5";
import Sheet from "../Components/Sheet";
import PartyQR from "../Components/PartyQR";
import { SegmentedControl, TextField } from "../Components/ui";
import { Button, Text } from "../Components/WrapperComponents";
import { AppContext } from "../AppContext";
import { CODE_LENGTH, cleanCode, clock, linkUrl, secondsLeft, spaced } from "./linkTools";
import "./Link.css";

const ShowCode = ({ socket }) => {
  const [code, setCode] = useState(null);
  const [left, setLeft] = useState(0);
  const [joinUrl, setJoinUrl] = useState("");

  const make = () => socket.emit("link:create");

  useEffect(() => {
    const onCode = next => {
      setCode(next);
      setLeft(secondsLeft(next.expiresAt));
    };
    socket.on("link:code", onCode);
    fetch("/api/party")
      .then(res => (res.ok ? res.json() : null))
      .then(party => party && setJoinUrl(party.joinUrl))
      .catch(() => {});
    make();
    return () => socket.off("link:code", onCode);
  }, []);

  useEffect(() => {
    if (!code) return;
    const timer = setInterval(() => setLeft(secondsLeft(code.expiresAt)), 1000);
    return () => clearInterval(timer);
  }, [code]);

  const expired = code && left === 0;

  return (
    <section className="ln-half ln-half-show">
      <div className="ln-title">Show a code</div>
      <Text className="ln-sub">Scan this or type the code on your other device.</Text>
      {code && (
        <div className={`ln-show ${expired ? "ln-expired" : ""}`}>
          {joinUrl && (
            <div className="ln-qr">
              <PartyQR url={linkUrl(joinUrl, code.code)} resolution={480} />
            </div>
          )}
          <div className="ln-code" aria-label={`Code ${code.code.split("").join(" ")}`}>{spaced(code.code)}</div>
          <div className="ln-time">{expired ? "Expired" : `Good for ${clock(left)}`}</div>
        </div>
      )}
      {!code && <div className="ln-wait"><span className="spinner" /></div>}
      <Button onClick={make}><IoRefresh /> New code</Button>
    </section>
  );
};

const EnterCode = ({ socket }) => {
  const [value, setValue] = useState("");
  const [pending, setPending] = useState(false);

  useEffect(() => {
    const stop = () => setPending(false);
    socket.on("link:failed", stop);
    return () => socket.off("link:failed", stop);
  }, []);

  const redeem = () => {
    if (value.length < CODE_LENGTH || pending) return;
    setPending(true);
    socket.emit("link:redeem", { code: value });
  };

  return (
    <section className="ln-half ln-half-enter">
      <div className="ln-title">Enter a code</div>
      <Text className="ln-sub">Got a code from your other device? Type it here.</Text>
      <div className="ln-field">
        <TextField
          accessibilityLabel="Link code"
          placeholder="ABC 234"
          value={value}
          onChange={({ value: next }) => setValue(cleanCode(next))}
          onKeyDown={e => e.key === "Enter" && redeem()}
        />
      </div>
      <div className="ln-warn">This device's plays and chats move to the other profile.</div>
      <Button primary onClick={redeem} disabled={value.length < CODE_LENGTH || pending}><IoLink /> Link this device</Button>
    </section>
  );
};

const LinkSheet = ({ onClose }) => {
  const { socket } = useContext(AppContext);
  const [mode, setMode] = useState(0);
  return (
    <Sheet title="Link another device" onClose={onClose} className="ln">
      {/* Phones show one half at a time so the drawer never has to scroll */}
      <div className="ln-switch">
        <SegmentedControl items={["Show a code", "Enter a code"]} selectedItemIndex={mode} onChange={({ activeIndex }) => setMode(activeIndex)} />
      </div>
      <div className={`ln-body ${mode === 0 ? "ln-on-show" : "ln-on-enter"}`}>
        <ShowCode socket={socket} />
        <EnterCode socket={socket} />
      </div>
    </Sheet>
  );
};

// Settings row: use Macrobeat on a phone and a computer as one person
export const LinkRow = () => {
  const [open, setOpen] = useState(false);
  return (
    <>
      <div className="se-row">
        <span className="se-text">
          <span className="se-label">Link another device</span>
          <span className="se-hint">Use Macrobeat on your phone and computer as one person.</span>
        </span>
        <Button onClick={() => setOpen(true)}><IoLink /> Link</Button>
      </div>
      <AnimatePresence>{open && <LinkSheet key="link" onClose={() => setOpen(false)} />}</AnimatePresence>
    </>
  );
};
