import React from "react";
import { Header, Text, Button } from "../Components/WrapperComponents";
import Modal from "../Components/Modal";
import { motion } from "motion/react";
import { AppContext } from "../AppContext";
import { avatarUrl } from "../Components/avatar";
import "../Components/overlays.css";

const variants = {
  initial: {
    scale: 0.92,
    opacity: 0
  },
  animate: {
    scale: 1,
    opacity: 1
  }
};

const ShortenName = Name => {
  if (!Name) return "";

  if (Name.length > 12) {
    return Name.substr(0, 9) + "...";
  }

  return Name;
};

const kickUser = (ctx, userKicked, Kicker) => {
  ctx.socket.emit("kickuser", { userKicked, Kicker });
};

const KickUser = props => {
  return (
    <Modal title="Kick User" {...props}>
      <AppContext.Consumer>
        {ctx =>
          ctx.users
            .filter(u => u.id !== ctx.userID)
            .map(({ name, avatarVersion, id }) => (
              <div className="md-row" key={id}>
                <div className="md-user">
                  <img src={avatarUrl(id, avatarVersion)} alt={name} />
                  <Text>{ShortenName(name)}</Text>
                </div>
                <Button onClick={() => kickUser(ctx, id, ctx.User.id)}>
                  Kick
                </Button>
              </div>
            ))
        }
      </AppContext.Consumer>
    </Modal>
  );
};

const KickedBy = (ctx, kickedBy) => {
  let user = ctx.users.find(usr => usr.id == kickedBy);
  return user ? user.name : "someone";
};

const YouveBeenKicked = props => {
  return (
    <div className="md-scrim" style={{ zIndex: 9999999 }}>
      <motion.div
        className="md"
        variants={variants}
        initial="initial"
        animate="animate"
        exit="initial"
      >
        <div className="md-title">
          <Header>You've Been Kicked</Header>
        </div>
        <div className="md-body">
          <AppContext.Consumer>
            {ctx =>
              ctx.users.map(({ name, id }) => {
                if (id !== ctx.userID) {
                  return <React.Fragment key={id} />;
                }

                return (
                  <div key={id} className="md-center">
                    <Header>{ShortenName(name)}</Header>
                    <Text>You were kicked by {KickedBy(ctx, props.kickedBy)}</Text>
                    <Text>Refresh to continue...</Text>
                    <Button primary onClick={() => window.location.reload()}>
                      Refresh
                    </Button>
                  </div>
                );
              })
            }
          </AppContext.Consumer>
        </div>
      </motion.div>
    </div>
  );
};

export default KickUser;
export { KickUser, YouveBeenKicked };
