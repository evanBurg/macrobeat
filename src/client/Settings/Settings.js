import React, { Component } from "react";
import { IoClose, IoOptions, IoPeople, IoPencil, IoQrCode } from "react-icons/io5";
import { Header, Text, Button } from "../Components/WrapperComponents";
import { motion, AnimatePresence } from "motion/react";
import { AppContext } from "../AppContext";
import { UserAvatar } from "../Components/avatar";
import ProfileScreen from "./ProfileScreen";
import { HostBadge } from "../People/HostBadge";
import StatusEditor from "../Status/StatusEditor";
import { ScrollLock, overlay } from "../Components/motion";
import { BackClose } from "../Components/backStack";
import { mediaControlsSupported } from "../mediaControls";
import { InstallRow } from "../Install/InstallRow";
import { LinkRow } from "../Link/LinkDevice";
import "./Settings.css";

class Settings extends Component {
  static contextType = AppContext;

  state = { editing: false };

  render() {
    const ctx = this.context;
    const { User, isHost } = ctx;
    const { editing } = this.state;

    return (
      <motion.div {...overlay().panel} className="se">
        <ScrollLock />
        <BackClose onClose={() => ctx.settingsOpen(false)} />
        <button type="button" className="se-close" aria-label="Close settings" title="Close settings" onClick={() => ctx.settingsOpen(false)}>
          <IoClose />
        </button>
        <div className="se-profile">
          <button type="button" className="se-face" aria-label="Edit your profile" title="Edit your profile" onClick={() => this.setState({ editing: true })}>
            <UserAvatar id={User.id} name={User.user} version={User.avatarVersion} size={96} />
            <span className="se-face-edit"><IoPencil /></span>
          </button>
          <Header className="se-name">{User.user || "Settings"}</Header>
          {isHost ? <HostBadge /> : <Text>Guest</Text>}
        </div>

        <div className="se-title">Party</div>
        <div className="se-group">
          <div className="se-row">
            <Text className="se-label">Join code</Text>
            <Button onClick={ctx.openJoinQr}><IoQrCode /> Show QR</Button>
          </div>
          {isHost && (
            <div className="se-row">
              <Text className="se-label">People</Text>
              <Button onClick={ctx.openPeople}><IoPeople /> Manage</Button>
            </div>
          )}
          {isHost && (
            <div className="se-row">
              <Text className="se-label">Party settings</Text>
              <Button onClick={ctx.openPartySettings}><IoOptions /> Manage</Button>
            </div>
          )}
        </div>

        <div className="se-title">This device</div>
        <div className="se-group">
          {mediaControlsSupported() && (
            <button type="button" role="switch" aria-checked={ctx.mediaControls} className="se-row se-toggle" onClick={() => ctx.setMediaControls(!ctx.mediaControls)}>
              <span className="se-text">
                <span className="se-label">Show in media controls</span>
                <span className="se-hint">Now playing appears in your notifications and lock screen. Might pause other audio on this device.</span>
              </span>
              <span className={`se-switch ${ctx.mediaControls ? "se-switch-on" : ""}`} aria-hidden="true"><i /></span>
            </button>
          )}

          {ctx.desktopNotificationsSupported && (
            <button type="button" role="switch" aria-checked={ctx.desktopNotifications} className="se-row se-toggle" onClick={() => ctx.setDesktopNotifications(!ctx.desktopNotifications)}>
              <span className="se-text">
                <span className="se-label">Desktop notifications</span>
                <span className="se-hint">A heads up when your song comes on or someone @mentions you while this tab is hidden.</span>
              </span>
              <span className={`se-switch ${ctx.desktopNotifications ? "se-switch-on" : ""}`} aria-hidden="true"><i /></span>
            </button>
          )}
          <InstallRow />
          <LinkRow />
        </div>

        <div className="se-title">Your status</div>
        <StatusEditor />

        <AnimatePresence>
          {editing && <ProfileScreen key="profile" close={() => this.setState({ editing: false })} />}
        </AnimatePresence>
      </motion.div>
    );
  }
}

export default Settings;
