import React, { Component } from "react";
import { IoClose } from "react-icons/io5";
import { Header, Text, Button } from "../Components/WrapperComponents";
import { Avatar } from "../Components/ui";
import { motion } from "motion/react";
import { AppContext } from "../AppContext";
import { avatarUrl } from "../Components/avatar";
import KickUser from './KickUser'
import "./Settings.css";

class Settings extends Component {
  constructor(props) {
    super(props);

    this.state = {
      kickUserOpen: false
    };
  }

  kickUser = () => this.setState({kickUserOpen: true})
  closeKickUser = () => this.setState({kickUserOpen: false})
  
  render() {
    let {kickUserOpen} = this.state;
    return (
      <AppContext.Consumer>
        {ctx => (
          <motion.div
            initial={{ y: -100, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: -100, opacity: 0 }}
            className="se"
          >
            <button type="button" className="se-close" aria-label="Close settings" onClick={() => ctx.settingsOpen(false)}>
              <IoClose />
            </button>
            <div className="se-profile">
              <Avatar size="lg" name="You" src={avatarUrl(ctx.User.id, ctx.User.avatarVersion)} />
              <Header className="se-name">{ctx.User.name || ctx.User.user || "Settings"}</Header>
              <Text>Settings</Text>
            </div>
            <div className="se-group">
              <div className="se-row">
                <Text className="se-label">Update User Info</Text>
                <Button onClick={() => ctx.identify()}>Update</Button>
              </div>
              <div className="se-row">
                <Text className="se-label">Kick User</Text>
                <Button onClick={this.kickUser}>Choose User</Button>
              </div>
            </div>
            <KickUser key="kick" toggleOpen={this.closeKickUser} open={kickUserOpen}/>
          </motion.div>
        )}
      </AppContext.Consumer>
    );
  }
}

export default Settings;
