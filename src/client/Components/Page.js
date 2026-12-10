import React from "react";
import { Heading } from "./ui";
import { AppContext } from "../AppContext";
import Loader from "./Loader";
import { UserAvatar } from "./avatar";

const Row = props => {
  return <div className="mb-row" style={props.style}>{props.children}</div>;
};

const Page = props => {
  return (
    <AppContext.Consumer>
      {context => (
        <div className="mb-page" style={props.style}>
          <div className="mb-page-head">
            <Heading size="md" className="mb-page-title">{props.heading}</Heading>
            {context.loading ? (
              <Loader />
            ) : (
              <button type="button" className="mb-page-avatar" aria-label="Settings" onClick={() => context.settingsOpen(true)}>
                <UserAvatar id={context.User.id} name={context.User.user} version={context.User.avatarVersion} size={40} />
              </button>
            )}
          </div>
          {props.children}
        </div>
      )}
    </AppContext.Consumer>
  );
};

export { Row, Page };

export default Page;
