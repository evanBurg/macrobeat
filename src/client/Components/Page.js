import React from "react";
import { Heading, Avatar } from "./ui";
import { AppContext } from "../AppContext";
import Loader from "./Loader";
import { avatarUrl } from "./avatar";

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
                <Avatar
                  size="md"
                  name="User"
                  src={avatarUrl(context.User.id, context.User.avatarVersion)}
                />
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
